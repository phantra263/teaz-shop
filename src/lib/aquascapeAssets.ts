import { applyShrimpShaderMotion, shrimpLengthCm } from "./aquariumShrimpMotion";
import { isShrimp } from "./aquariumShrimp";
import * as T from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { scapeItems } from "./aquariumScape";
import type { ScapeItemKind } from "./aquariumScape";

const keys: Record<Exclude<ScapeItemKind, "mound">, string> = {
  snail: "zebra-nerite", shrimp: "cherry-shrimp", amano: "amano-shrimp", blueShrimp: "blue-dream-shrimp",
  beeShrimp: "crystal-red-shrimp", fanShrimp: "bamboo-shrimp",
  seiryu: "seiryu-rock-large", rock: "seiryu-rock-medium", pebble: "river-pebble", wood: "driftwood-branch",
  anubias: "anubias", java: "java-fern", crypt: "cryptocoryne", rotala: "rotala",
  ribbon: "vallisneria", hairgrass: "dwarf-hairgrass", moss: "java-moss",
};
const lengths: Record<Exclude<ScapeItemKind, "mound">, number> = {
  snail: .48, shrimp: .70, amano: .64, blueShrimp: .71, beeShrimp: .48, fanShrimp: .88,
  seiryu: 2, rock: 1.08, pebble: .53, wood: 1.38, anubias: 1.02, java: 1.1, crypt: .88,
  rotala: 1.72, ribbon: 2.05, hairgrass: .36, moss: .52,
};
const directory = import.meta.env.BASE_URL + "models/aquascape/";
const draco = new DRACOLoader().setDecoderPath(import.meta.env.BASE_URL + "models/draco/");
const loader = new GLTFLoader().setDRACOLoader(draco);
const models = new Map<ScapeItemKind, { pivot: T.Object3D; clips: T.AnimationClip[]; cherryBase?: boolean }>();
let pending: Promise<void> | undefined;

type AssetEntry = { photo?: string; file?: string | null; size?: number; forwardAxis?: "+Z" | "-Z"; rotation?: [number, number, number] };

const photoLoader = new T.TextureLoader();
const photoDirectory = import.meta.env.BASE_URL + "textures/invertebrates/";

async function applyInvertebratePhoto(scene: T.Group, key: string) {
  if (!/^[a-z]+(?:-[a-z]+)+$/.test(key)) return;
  const [map, bumpMap, tailMask] = await Promise.allSettled([
    photoLoader.loadAsync(photoDirectory + key + ".webp"),
    photoLoader.loadAsync(photoDirectory + key + "-height.webp"),
    key === "zebra-nerite" ? Promise.resolve(null) : photoLoader.loadAsync(photoDirectory + key + "-tail-alpha.webp"),
  ]);
  if (map.status !== "fulfilled") return;
  map.value.colorSpace = T.SRGBColorSpace;
  map.value.anisotropy = 4;
  const materials = new Map<T.Material, T.MeshPhysicalMaterial>();
  scene.traverse(object => {
    if (!(object instanceof T.Mesh) || Array.isArray(object.material)) return;
    const source = object.material;
    const shell = object.name === "NeriteShell";
    const flank = source.name === "PhotoCarapace" || shell;
    const tail = source.name === "PhotoTail";
    if (!object.geometry.hasAttribute("uv") || !(flank || tail || source.name === "PhotoLimbs")) return;
    if (shell || tail) {
      const uv = object.geometry.getAttribute("uv");
      const position = object.geometry.getAttribute("position");
      for (let i = 0; i < uv.count; i++) {
        if (shell) uv.setXY(i, T.MathUtils.clamp((position.getX(i) + .35) / .55, 0, 1),
          T.MathUtils.clamp((position.getY(i) - .03) / .50, 0, 1));
        // The fan is a blade chart, not a cylindrical cross-section.
        else uv.setY(i, (i % 13) / 12);
      }
      uv.needsUpdate = true;
    }
    let shaded = materials.get(source);
    if (!shaded) {
      shaded = source.clone() as T.MeshPhysicalMaterial;
      shaded.vertexColors = false;
      shaded.color.set(0xffffff);
      shaded.map = map.value;
      shaded.roughness = .18;
      shaded.clearcoat = .85;
      shaded.transmission = shell ? 0 : .25;
      if (bumpMap.status === "fulfilled") shaded.bumpMap = bumpMap.value;
      shaded.bumpScale = .015;
      if (tail && tailMask.status === "fulfilled" && tailMask.value) {
        shaded.alphaMap = tailMask.value;
        shaded.alphaTest = .15;
        shaded.transparent = true;
        shaded.side = T.DoubleSide;
        shaded.depthWrite = false;
      }
      materials.set(source, shaded);
    }
    object.material = shaded;
  });
}

async function load(kind: keyof typeof keys, entry: AssetEntry) {
  const file = entry.file && /^[^/\\:\x00-\x1f]+\.glb$/i.test(entry.file) ? entry.file : null;
  let asset;
  if (isShrimp(kind)) {
    const imported = import.meta.env.BASE_URL + "models/invertebrates/" + encodeURIComponent(keys[kind] + ".glb");
    const response = await fetch(imported, { method: "HEAD" }).catch(() => null);
    if (response?.ok && !response.headers.get("content-type")?.includes("text/html")) {
      asset = await loader.loadAsync(imported).catch(() => undefined);
      if (asset) entry = { forwardAxis: entry.forwardAxis ?? "+Z", rotation: entry.rotation };
    }
  }
  if (!asset && !file && kind !== "shrimp") return;
  if (!asset && !file) entry.forwardAxis ??= "+Z";
  const { scene, animations } = asset ?? await loader.loadAsync(directory + encodeURIComponent(file ?? "cherry-shrimp.glb"))
    .catch(error => {
      if (kind !== "shrimp" || file === "cherry-shrimp.glb") throw error;
      return loader.loadAsync(directory + "cherry-shrimp.glb");
    });
  if (entry.photo && (isShrimp(kind) || kind === "snail")) await applyInvertebratePhoto(scene, entry.photo);
  const pivot = new T.Group();
  const content = new T.Group();
  pivot.add(content);
  content.add(scene);
  if (entry.rotation?.length === 3 && entry.rotation.every(Number.isFinite)) {
    content.rotation.set(...entry.rotation.map(T.MathUtils.degToRad) as [number, number, number]);
  }
  if (entry.forwardAxis) content.rotateY(entry.forwardAxis === "+Z" ? Math.PI / 2 : -Math.PI / 2);
  const bounds = new T.Box3().setFromObject(content, true);
  const size = bounds.getSize(new T.Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(longest) || longest < .0001) throw new Error("Empty aquascape asset");
  content.position.copy(bounds.getCenter(new T.Vector3()).negate());
  content.position.y = -bounds.min.y;
  const target = isShrimp(kind) ? shrimpLengthCm[kind] * .1 : typeof entry.size === "number" && entry.size > 0 && entry.size <= 5 ? entry.size : lengths[kind];
  pivot.scale.setScalar(target / longest);
  models.set(kind, { pivot, clips: animations, cherryBase: kind === "shrimp" });
}

export function prepareScapeAssets() {
  pending ??= fetch(directory + "catalog.json").then(async response => {
    if (!response.ok) return;
    const entries = await response.json() as Record<string, AssetEntry>;
    await Promise.allSettled((Object.keys(keys) as (keyof typeof keys)[]).map(kind => load(kind, entries[keys[kind]] ?? {})));
    const cherry = models.get("shrimp");
    if (!cherry) return;
    for (const kind of Object.keys(shrimpLengthCm) as (keyof typeof shrimpLengthCm)[]) {
      if (models.has(kind)) continue;
      const pivot = clone(cherry.pivot);
      pivot.scale.multiplyScalar(shrimpLengthCm[kind] / shrimpLengthCm.shrimp);
      models.set(kind, { pivot, clips: [], cherryBase: true });
    }
  }).catch(() => {});
  return pending;
}

export function cloneScapeAsset(kind: ScapeItemKind, time: { value: number }) {
  const source = models.get(kind);
  if (!source) return null;
  const root = clone(source.pivot);
  const crawl = source.clips.find(clip => /walk|crawl|graz/i.test(clip.name)) ?? source.clips[0];
  const invertebrate = isShrimp(kind) || kind === "snail";
  const mixer = invertebrate && !source.cherryBase && crawl ? new T.AnimationMixer(root) : null;
  const gait = mixer && crawl ? mixer.clipAction(crawl).play() : null;
  let lastTime: number | undefined;
  let pose = mixer && gait ? (time: number, stride: number, grazing: boolean, dart: boolean) => {
    gait.timeScale = dart ? 1.8 : grazing ? 1.25 : .35 + stride * .8;
    mixer.update(lastTime === undefined ? 0 : Math.min(.05, time - lastTime));
    lastTime = time;
  } : undefined;
  const owned = new Set<T.Material>();
  if (isShrimp(kind) && !gait) pose = applyShrimpShaderMotion(root, owned, source.cherryBase ? kind : undefined);
  const bounds = new T.Box3().setFromObject(root, true);
  root.updateMatrixWorld(true);
  const isPlant = !scapeItems[kind].surface && !invertebrate;
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return;
    object.castShadow = !invertebrate;
    object.receiveShadow = true;
    if (!isPlant) return;
    const frame = object.matrixWorld.clone();
    const inverse = frame.clone().invert();
    const origin = new T.Vector3().applyMatrix4(inverse);
    const sideways = new T.Vector3(1, 0, .36).applyMatrix4(inverse).sub(origin);
    const material = (source: T.Material) => {
      const result = source.clone();
      owned.add(result);
      result.side = T.DoubleSide;
      result.customProgramCacheKey = () => "aquascape-glb-current";
      result.onBeforeCompile = shader => {
        shader.uniforms.scapeTime = time;
        shader.uniforms.scapeFrame = { value: frame };
        shader.uniforms.scapeSide = { value: sideways };
        shader.uniforms.scapeHeight = { value: Math.max(.06, bounds.max.y) };
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nuniform float scapeTime,scapeHeight;\nuniform mat4 scapeFrame;\nuniform vec3 scapeSide;")
          .replace("#include <skinning_vertex>", `#include <skinning_vertex>
            vec3 leafPosition = (scapeFrame * vec4(transformed,1.0)).xyz;
            float sway = pow(clamp(leafPosition.y/scapeHeight,0.0,1.0),1.65);
            float phase = scapeTime*.92 + dot(modelMatrix[3].xz,vec2(.72,1.14));
            transformed += scapeSide * sin(phase + leafPosition.y*.77) * sway * min(.075,scapeHeight*.09);`);
      };
      return result;
    };
    object.material = Array.isArray(object.material) ? object.material.map(material) : material(object.material);
  });
  return { root, pose, dispose() {
    mixer?.stopAllAction();
    mixer?.uncacheRoot(root);
    owned.forEach(material => material.dispose());
  } };
}
