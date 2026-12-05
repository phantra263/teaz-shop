import { loadFishUvPhoto } from "./aquariumPhotoTextures";
import { describeFallback, fallbackSkin, neutralScaleRelief, resizeFallbackGeometry } from "./aquariumFallbackLook";
import * as T from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { projectWaterCaustics } from "./aquariumLighting";
import { fishSpecies, photoFishKinds } from "./fishSpecies";
import type { FishKind } from "./fishSpecies";

const native = new Set<FishKind>(photoFishKinds);
const groupRig: Partial<Record<(typeof fishSpecies)[FishKind]["group"], string>> = {
  "Ông tiên": "angel", "Cá đĩa": "discus", "Phượng hoàng": "cichlid",
  Sặc: "cichlid", "Cá chuột": "cory", Betta: "flowing", "Bảy màu": "flowing",
  "Molly, mún, kiếm": "cichlid", Barb: "cichlid",
};
const rigFor = (kind: FishKind) => native.has(kind) ? kind : kind === "denison" ? "danio" : groupRig[fishSpecies[kind].group] ?? "neon";
const bundledRigs = new Set([...photoFishKinds, ...Object.values(groupRig)].map(rig => rig + ".glb"));
const directory = import.meta.env.BASE_URL + "models/fish/";
const draco = new DRACOLoader().setDecoderPath(import.meta.env.BASE_URL + "models/draco/").setDecoderConfig({ type: "wasm" });
draco.setWorkerLimit(2);
const loader = new GLTFLoader().setDRACOLoader(draco);
const rigs = new Map<string, ReturnType<GLTFLoader["loadAsync"]>>();

type ForwardAxis = "+X" | "-X" | "+Y" | "-Y" | "+Z" | "-Z";
type CatalogEntry = {
  file: string;
  forwardAxis?: ForwardAxis | "auto";
  nose?: ForwardAxis;
  rotationOffset?: [number, number, number];
  swimClip?: string;
  photoUvLayout?: "teaz-body-v1";
  tint?: boolean;
};
type FishAssetCatalog = Record<string, CatalogEntry | undefined>;
let catalog: Promise<FishAssetCatalog> | undefined;
function loadCatalog() {
  catalog ??= fetch(directory + "catalog.json").then(response => {
    if (!response.ok) throw new Error("Fish asset catalog unavailable");
    return response.json() as Promise<FishAssetCatalog>;
  }).catch(() => ({}));
  return catalog;
}

function loadRig(file: string) {
  if (typeof file !== "string" || !/^[^/\\:\x00-\x1f]+\.glb$/i.test(file)) throw new Error("Invalid fish asset filename");
  let task = rigs.get(file);
  if (!task) {
    task = loader.loadAsync(directory + encodeURIComponent(file)).catch(error => { rigs.delete(file); throw error; });
    rigs.set(file, task);
  }
  return task;
}

// Conservative steering proxy, independent of the rendered model's dimensions.
export function fishWidthRatio(kind: FishKind) {
  const { group } = fishSpecies[kind];
  if (kind === "gold" || group === "Cá chuột" || group === "Phượng hoàng") return .31;
  if (group === "Ông tiên" || group === "Cá đĩa") return .145;
  if (group === "Tetra" || group === "Rasbora" || group === "Danio") return .185;
  return .22;
}

const weightNames = ["WaveLeft", "WaveRight", "DelayedLeft", "DelayedRight",
  "PectoralStroke", "TailForeshortening", "GillBreath"] as const;
const axes: Record<ForwardAxis, T.Vector3> = {
  "+X": new T.Vector3(1, 0, 0), "-X": new T.Vector3(-1, 0, 0),
  "+Y": new T.Vector3(0, 1, 0), "-Y": new T.Vector3(0, -1, 0),
  "+Z": new T.Vector3(0, 0, 1), "-Z": new T.Vector3(0, 0, -1),
};

function inferForward(model: T.Object3D) {
  const bounds = new T.Box3().setFromObject(model, true);
  const dimensions = bounds.getSize(new T.Vector3());
  // glTF is Y-up. An especially tall silhouette can still be an angelfish or discus.
  const spine = dimensions.x > dimensions.z * 1.08 ? "x" : "z";
  const side = spine === "x" ? "z" : "x";
  const length = bounds.max[spine] - bounds.min[spine];
  if (length <= 1e-6) return axes["+Z"];
  const profiles = Array.from({ length: 14 }, () => ({ min: Infinity, max: -Infinity }));
  const point = new T.Vector3();
  model.traverse(object => {
    if (!(object instanceof T.Mesh)) return;
    const points = object.geometry.getAttribute("position");
    if (!points) return;
    for (let i = 0; i < points.count; i++) {
      point.fromBufferAttribute(points, i).applyMatrix4(object.matrixWorld);
      const bin = Math.max(0, Math.min(13, Math.floor(14 * (point[spine] - bounds.min[spine]) / length)));
      profiles[bin].min = Math.min(profiles[bin].min, point[side]);
      profiles[bin].max = Math.max(profiles[bin].max, point[side]);
    }
  });
  const width = (from: number) => profiles.slice(from, from + 3)
    .reduce((sum, bin) => sum + Math.max(0, bin.max - bin.min), 0);
  const sign = width(1) > width(10) * 1.18 ? "-" : "+";
  return axes[(sign + spine.toUpperCase()) as ForwardAxis];
}

export function normalizeFishGLB(model: T.Object3D, configuration: CatalogEntry | undefined, sizeCm: number) {
  const group = new T.Group();
  const orientation = new T.Group();
  orientation.add(model);
  group.add(orientation);
  const axis = configuration?.forwardAxis ?? configuration?.nose ?? "+Z";
  const forward = axis === "auto" ? inferForward(model) : axes[axis];
  orientation.quaternion.setFromUnitVectors(forward ?? axes["+Z"], axes["+X"]);
  if (configuration?.rotationOffset?.every(Number.isFinite)) {
    const [x, y, z] = configuration.rotationOffset.map(T.MathUtils.degToRad);
    orientation.quaternion.premultiply(new T.Quaternion().setFromEuler(new T.Euler(x, y, z)));
  }
  const bounds = new T.Box3().setFromObject(orientation, true);
  const length = bounds.max.x - bounds.min.x;
  if (!Number.isFinite(length) || length < 1e-6) throw new Error("Invalid fish model length");
  orientation.position.copy(bounds.getCenter(new T.Vector3())).negate();
  // The tank applies its world-units-per-centimeter conversion to this normalized model.
  group.scale.setScalar(sizeCm / length);
  return { group, length };
}

type Wave = { value: T.Vector2 };

type SwimSpine = { toFish: T.Matrix4; sideways: T.Vector3; halfLength: number };

function applySwimWave(shader: Parameters<T.Material["onBeforeCompile"]>[0], wave: Wave, spine: SwimSpine) {
  shader.uniforms.swimWave = wave;
  shader.uniforms.swimToFish = { value: spine.toFish };
  shader.uniforms.swimSideways = { value: spine.sideways };
  shader.uniforms.swimHalfLength = { value: spine.halfLength };
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>
      uniform vec2 swimWave;
      uniform mat4 swimToFish;
      uniform vec3 swimSideways;
      uniform float swimHalfLength;`)
    .replace("#include <skinning_vertex>", `#include <skinning_vertex>
      float spineX = (swimToFish * vec4(transformed,1.0)).x;
      float tailward = clamp((swimHalfLength-spineX)/(2.0*swimHalfLength),0.0,1.0);
      float tailWeight = smoothstep(.29,1.0,tailward);
      transformed += swimSideways * sin(swimWave.x-5.5*tailward)
        * tailWeight*tailWeight * .176 * swimHalfLength * swimWave.y;`);
}

type FallbackSkin = { map: T.CanvasTexture; relief: T.Texture; metallic: boolean; finColor: T.Color };

function shadeMaterial(source: T.Material, fin: boolean, tint: T.Color | null,
  vivid: { value: number }, time: { value: number }, wave?: Wave, spine?: SwimSpine, skin?: FallbackSkin, photo?: T.Texture) {
  if (!(source instanceof T.MeshStandardMaterial)) {
    const material = source.clone();
    if (wave && spine) {
      material.customProgramCacheKey = () => "aquarium-static-wave";
      material.onBeforeCompile = shader => applySwimWave(shader, wave, spine);
    }
    return material;
  }
  const material = source instanceof T.MeshPhysicalMaterial ? source.clone() : new T.MeshPhysicalMaterial();
  if (!(source instanceof T.MeshPhysicalMaterial)) {
    T.MeshStandardMaterial.prototype.copy.call(material, source);
    material.defines = { STANDARD: "", PHYSICAL: "" };
  }
  material.envMapIntensity = 1.4;
  if (skin) {
    material.map = fin ? null : skin.map;
    material.color.copy(fin ? skin.finColor : new T.Color("white"));
    if (!fin && !material.normalMap && !material.bumpMap) {
      material.bumpMap = skin.relief;
      material.bumpScale = .014;
    }
    if (!fin && skin.metallic) {
      material.metalness = Math.max(.27, material.metalness);
      material.iridescence = .19;
    }
  }
  if (fin) {
    material.transparent = true;
    material.alphaTest = Math.max(.05, material.alphaTest);
    material.depthWrite = false;
    material.side = T.DoubleSide;
    material.forceSinglePass = true;
  } else {
    material.clearcoat = .85;
    material.clearcoatRoughness = .12;
    // Roughness textures are multipliers. Keep their authored range when a map is present.
    if (!material.roughnessMap) material.roughness = skin ? .36 : .25;
    if (skin) material.clearcoat = .33;
  }
  material.customProgramCacheKey = () => `aquarium-native-${fin}-${Boolean(wave)}-${Boolean(photo)}`;
  material.onBeforeCompile = shader => {
    if (wave && spine) applySwimWave(shader, wave, spine);
    if (photo) {
      shader.uniforms.fishUvPhoto = { value: photo };
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D fishUvPhoto;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          #ifdef USE_MAP
            vec4 uvPhoto = texture2D(fishUvPhoto, vMapUv);
            float confidence = smoothstep(.10,.82,uvPhoto.a);
            diffuseColor.rgb = mix(diffuseColor.rgb, uvPhoto.rgb, confidence);
          #endif`);
    }
    shader.uniforms.speciesTint = { value: tint ?? new T.Color("white") };
    shader.uniforms.speciesTintMix = { value: tint ? .55 : 0 };
    shader.uniforms.fishVivid = vivid;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform vec3 speciesTint;
        uniform float speciesTintMix, fishVivid;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float luma = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        float peak = max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
        float low = min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
        float chroma = (peak-low)/max(.01,peak);
        float mask = smoothstep(.04,.26,luma)*(1.0-smoothstep(.76,.98,luma));
        float tintLuma = dot(speciesTint,vec3(.2126,.7152,.0722));
        vec3 tintColor = clamp(speciesTint*(luma/max(tintLuma,.16)),0.0,1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb,tintColor,speciesTintMix*mask*mix(.65,1.0,chroma));
        diffuseColor.rgb = mix(vec3(luma),diffuseColor.rgb,1.0+.18*fishVivid);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        ${fin ? "totalEmissiveRadiance += diffuseColor.rgb * (.055 + .12 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0));" : ""}`);
    projectWaterCaustics(shader, time, .48);
  };
  return material;
}

function isFinMaterial(material: T.Material) {
  return material.userData.fishPart === "fin" || /\b(fin|fins|membrane|membranes)\b/i.test(material.name);
}

export function createGlbFishLibrary(vivid = { value: 0 }, time = { value: 0 }) {
  const materials = new Set<T.Material>();
  const photoMaps = new Map<FishKind, Promise<T.Texture | null>>();
  const skins = new Map<FishKind, FallbackSkin>();
  const geometries = new Map<FishKind, Map<string, T.BufferGeometry>>();
  let relief: T.Texture | undefined;
  let disposed = false;

  return {
    async build(kind: FishKind) {
      const catalog = await loadCatalog();
      const profile = fishSpecies[kind];
      const rig = rigFor(kind);
      const genus = profile.scientific.split(" ")[0];
      const candidates = [catalog[kind], catalog["genus:" + genus], catalog["archetype:" + rig]]
        .filter((entry): entry is CatalogEntry => Boolean(entry));
      const bundled: CatalogEntry = { file: rig + ".glb", forwardAxis: "+X", tint: !native.has(kind) };
      let configuration = bundled;
      let asset: Awaited<ReturnType<typeof loadRig>> | undefined;
      for (const candidate of [...candidates, bundled]) {
        try {
          asset = await loadRig(candidate.file);
          configuration = candidate;
          break;
        } catch (error) {
          if (candidate === bundled) throw error;
          console.warn("Skipping unavailable fish GLB:", candidate.file, error);
        }
      }
      if (!asset) throw new Error("Fish asset unavailable: " + kind);
      let photo: T.Texture | null = null;
      if (bundledRigs.has(configuration.file) || configuration.photoUvLayout === "teaz-body-v1") {
        let task = photoMaps.get(kind);
        if (!task) {
          task = loadFishUvPhoto(kind).catch(() => null);
          photoMaps.set(kind, task);
        }
        photo = await task;
      }
      if (disposed) throw new Error("Fish library disposed");
      const model = clone(asset.scene);
      let skin: FallbackSkin | undefined;
      if (bundledRigs.has(configuration.file) && !(native.has(kind) && configuration.file === kind + ".glb")) {
        const look = describeFallback(kind);
        skin = skins.get(kind);
        if (!skin) {
          relief ??= neutralScaleRelief();
          skin = { map: fallbackSkin(kind, look), relief, metallic: look.metallic, finColor: new T.Color(look.discus ? "white" : profile.fin) };
          skins.set(kind, skin);
        }
        let meshes = geometries.get(kind);
        if (!meshes) {
          meshes = new Map();
          geometries.set(kind, meshes);
        }
        model.traverse(object => {
          if (!(object instanceof T.Mesh)) return;
          const fin = !Array.isArray(object.material) && isFinMaterial(object.material);
          const key = object.geometry.uuid + String(fin);
          let geometry = meshes.get(key);
          if (!geometry) {
            const builtInProfile = configuration.file === "barb.glb" || configuration.file === "danio.glb";
            const shape = builtInProfile ? { ...look, height: 1, width: 1 } : look;
            geometry = resizeFallbackGeometry(object.geometry, fin, shape, profile.fins);
            meshes.set(key, geometry);
          }
          object.geometry = geometry;
        });
      }
      const { group, length } = normalizeFishGLB(model, configuration, profile.lengthCm);
      group.updateMatrixWorld(true);
      const worldToFish = group.matrixWorld.clone().invert();
      const animated: { weights: number[]; indices: number[] }[] = [];
      const clip = configuration.swimClip ? asset.animations.find(item => item.name === configuration.swimClip)
        : asset.animations.find(item => /swim/i.test(item.name) && !item.tracks.every(track => track.name.endsWith(".morphTargetInfluences")));
      if (configuration.swimClip && !clip) throw new Error("Missing fish swim clip: " + configuration.swimClip);
      const mixer = clip ? new T.AnimationMixer(model) : undefined;
      if (clip) mixer?.clipAction(clip).play();
      const wave: Wave = { value: new T.Vector2() };
      const tint = configuration.tint && !skin ? new T.Color(fishSpecies[kind].body) : null;
      const instanceMaterials = new Map<string, T.Material>();
      model.updateMatrixWorld(true);
      model.traverse(object => {
        if (!(object instanceof T.Mesh)) return;
        object.receiveShadow = true;
        const indices = weightNames.map(name => object.morphTargetDictionary?.[name] ?? -1);
        const nativeSwim = indices.every(index => index >= 0) && Boolean(object.morphTargetInfluences);
        if (nativeSwim && !mixer) animated.push({ weights: object.morphTargetInfluences!, indices });
        let spine: SwimSpine | undefined;
        if (!nativeSwim && !mixer && !(object instanceof T.SkinnedMesh)) {
          const toFish = worldToFish.clone().multiply(object.matrixWorld);
          if (Math.abs(toFish.determinant()) > 1e-10) {
            const inverse = toFish.clone().invert();
            const origin = new T.Vector3().applyMatrix4(inverse);
            const sideways = new T.Vector3(0, 0, 1).applyMatrix4(inverse).sub(origin);
            spine = { toFish, sideways, halfLength: length / 2 };
          }
        }
        const customize = (source: T.Material) => {
          const key = source.uuid + (spine ? object.uuid : "");
          let result = instanceMaterials.get(key);
          if (!result) {
            const taggedFin = isFinMaterial(source);
            result = shadeMaterial(source, taggedFin, tint, vivid, time, spine ? wave : undefined, spine, skin, taggedFin ? undefined : photo ?? undefined);
            instanceMaterials.set(key, result);
            materials.add(result);
          }
          return result;
        };
        object.material = Array.isArray(object.material) ? object.material.map(customize) : customize(object.material);
      });

      return {
        group,
        pose(dt: number, phase: number, power: number, flutter: number, breath: number, speed: number) {
          wave.value.set(phase, power);
          mixer?.update(dt * (.35 + speed * 1.25));
          const stroke = Math.sin(phase) * power, delayed = -Math.cos(phase) * power;
          for (const { weights, indices } of animated) {
            weights[indices[0]] = Math.max(0, stroke);
            weights[indices[1]] = Math.max(0, -stroke);
            weights[indices[2]] = Math.max(0, delayed);
            weights[indices[3]] = Math.max(0, -delayed);
            weights[indices[4]] = flutter;
            weights[indices[5]] = (Math.sin(phase - 1.65) * power) ** 2;
            weights[indices[6]] = breath;
          }
        },
        dispose() {
          mixer?.stopAllAction();
          mixer?.uncacheRoot(model);
          for (const material of instanceMaterials.values()) {
            materials.delete(material);
            material.dispose();
          }
          instanceMaterials.clear();
        },
      };
    },
    dispose() {
      disposed = true;
      for (const material of materials) material.dispose();
      materials.clear();
      for (const task of photoMaps.values()) void task.then(map => map?.dispose());
      photoMaps.clear();
      for (const skin of skins.values()) skin.map.dispose();
      skins.clear();
      relief?.dispose();
      for (const group of geometries.values()) for (const geometry of group.values()) geometry.dispose();
      geometries.clear();
    },
  };
}
