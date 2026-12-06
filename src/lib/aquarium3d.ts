import type { ShrimpMotion } from "./aquariumShrimpMotion";
import { createShrimp, isShrimp } from "./aquariumShrimp";
import { cloneScapeAsset, prepareScapeAssets } from "./aquascapeAssets";
import { defaultScape, scapeItems } from "./aquariumScape";
import type { ScapeSettings, ScapeItemKind, ScapePose, PlacedScapeItem } from "./aquariumScape";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { createAquascape } from "./aquariumFlora";
import { lightWithRoom, projectWaterCaustics } from "./aquariumLighting";
import { createGlbFishLibrary, fishWidthRatio } from "./aquariumGlbFish";
import { createSwimSimulation } from "./aquariumSteering";
import type { SwimObstacle, Swimmer } from "./aquariumSteering";
import { createSwimRoute } from "./aquariumSwim";
import * as T from "three";
import { SimplexNoise } from "three/addons/math/SimplexNoise.js";
import type { AquariumPlant, PlantKind } from "./aquarium";
import { aquariumSizeCm, fishKinds, fishSpecies } from "./fishSpecies";
import type { FishCounts, FishKind } from "./fishSpecies";

const unitsPerCm = .1;
const span = aquariumSizeCm.length * unitsPerCm;
const depth = aquariumSizeCm.depth * unitsPerCm;
const up = new T.Vector3(0, 1, 0);
const sample = (seed: number) => {
  const wave = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return wave - Math.floor(wave);
};

function baseSubstrateHeight(x: number, z: number) {
  const back = (1 - z / (depth / 2)) * .5;
  const leftHill = Math.exp(-(((x + 3.7) / 2.14) ** 2 + ((z + 1.22) / 1.24) ** 2));
  const rightHill = Math.exp(-(((x - 3.75) / 1.77) ** 2 + ((z + .83) / 1.36) ** 2));
  const ripples = Math.sin(x * 2.1 + z * .9) * Math.cos(z * 2.9 - x * .46);
  return .012 + back * .28 + leftHill * .36 + rightHill * .49 + ripples * .035;
}

function substrateGeometry() {
  const geometry = new T.BoxGeometry(span, .31, depth, 64, 1, 36);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 0) position.setY(i, -.31);
    else position.setY(i, baseSubstrateHeight(position.getX(i), position.getZ(i)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function stalkBend(t: number) {
  return -Math.sin(t * Math.PI) * .12;
}

function stalkGeometry() {
  const geometry = new T.CylinderGeometry(.013, .026, 1, 6, 9);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) + .5;
    position.setXYZ(i, position.getX(i) + stalkBend(y), y, position.getZ(i));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function leafGeometry(kind: PlantKind) {
  const leaf = new T.PlaneGeometry(2, 2, 23, 9);
  const broad = kind === "anubias";
  const positions = leaf.getAttribute("position");
  const colors: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const width = positions.getY(i);
    const t = (x + 1) / 2;
    const envelope = Math.pow(Math.max(.00001, Math.sin(t * Math.PI)), broad ? .76 : 1.15)
      * (1.12 - t * .28);
    const edge = 1 + (broad ? .025 : .085) * Math.sin(x * 23);
    const curl = Math.sin(x * 4 - width) * width * width * .15;
    positions.setXYZ(i, x, Math.sin(t * Math.PI * 1.16) * .64 - width * width * envelope * .36 - t ** 3 * (broad ? .36 : .63) + curl,
      width * envelope * edge + Math.sin(x * 2.4) * .12 * (broad ? .45 : 1));
    const vein = 1 - Math.min(1, Math.abs(width) * 4);
    const branches = Math.pow(Math.max(0, Math.cos((x - Math.abs(width) * .27) * 23)), 10);
    const pigment = .74 + vein * .29 + branches * .13;
    colors.push(pigment, pigment, pigment * .95);
  }
  leaf.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  leaf.computeVertexNormals();
  return leaf;
}

function stoneGeometry(detail: number) {
  let seed = 2;
  const noise = new SimplexNoise({ random: () => sample(seed++) });
  const shell = new T.IcosahedronGeometry(1, detail);
  shell.deleteAttribute("normal");
  shell.deleteAttribute("uv");
  const stone = mergeVertices(shell);
  shell.dispose();
  const positions = stone.getAttribute("position");
  const colors: number[] = [];
  const pigment = new T.Color();
  const mineral = new T.Color("#afa18a"), shale = new T.Color("#bfbeb0");
  function fbm(x: number, y: number, z: number) {
    let value = 0;
    for (let octave = 0, amplitude = .56; octave < 4; octave++, amplitude *= .49) {
      value += noise.noise3d(x, y, z) * amplitude;
      x = x * 2.09 + 13.1; y = y * 2.09 - 6.6; z = z * 2.09 + 2.43;
    }
    return value;
  }
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const form = fbm(x * 1.7, y * 1.9, z * 1.8);
    const warp = noise.noise3d(x * 1.8 + 4, y * 1.4, z * 1.7);
    const strata = (y + x * .21 - z * .12 + warp * .062) * 26;
    const ridges = (1 - Math.abs(Math.sin(strata))) ** 5;
    const fineRidges = (1 - Math.abs(Math.sin(strata * 2.01 + warp))) ** 3;
    const seams = .72 * ridges + .28 * fineRidges;
    const exposure = .55 + .45 * noise.noise3d(x * 2.6, y * 1.5 + 4, z * 2.3);
    const radius = T.MathUtils.clamp(.98 + form * .26 - seams * .14 * exposure, .76, 1.09);
    const cut = 1 / Math.max(1, Math.abs(x + .24 * y) * 1.21, Math.abs(y - z * .14) * 1.37, Math.abs(z - .17 * x) * 1.22);
    positions.setXYZ(i, x * radius * cut + y * .16, y * radius * cut, z * radius * cut);
    pigment.copy(shale).lerp(mineral, clamp(.25 + form * .48, 0, 1))
      .multiplyScalar(.77 + .12 * Math.sin(strata) - seams * .49 * exposure).toArray(colors, i * 3);
  }
  stone.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  stone.computeVertexNormals();
  return stone;
}
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
export type AquariumFood = "pellets" | "flakes";
export type AquariumHealth = Partial<Record<FishKind | ScapeItemKind, number>>;
export type TankAngle = "front" | "side" | "back" | "top";

export const aquariumQuality = {
  low: { label: "Thấp", ratio: .78, segments: 24, detail: .24, moss: 620, pixels: 900_000 },
  medium: { label: "Vừa", ratio: 1, segments: 40, detail: .63, moss: 980, pixels: 1_500_000 },
  high: { label: "Cao", ratio: 1.5, segments: 64, detail: 1, moss: 1500, pixels: 2_800_000 },
  ultra: { label: "Siêu cao", ratio: 2.2, segments: 96, detail: 1.2, moss: 1500, pixels: 5_000_000 },
};
export type QualityLevel = keyof typeof aquariumQuality;
export type QualityChoice = QualityLevel | "auto";
export type AquariumColor = "natural" | "vivid";
const qualityLevels = Object.keys(aquariumQuality) as QualityLevel[];

export function mountAquarium3D(canvas: HTMLCanvasElement, onUnavailable: () => void) {
  let renderer: T.WebGLRenderer;
  try {
    const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!context) return null;
    renderer = new T.WebGLRenderer({ canvas, context });
  } catch {
    return null;
  }
  let mounds: PlacedScapeItem[] = [];
  function substrateHeight(x: number, z: number) {
    let height = baseSubstrateHeight(x, z);
    for (const mound of mounds) {
      const dx = x - mound.position[0], dz = z - mound.position[2];
      const c = Math.cos(mound.rotation), s = Math.sin(mound.rotation);
      const radial = ((dx*c-dz*s)/(1.15*mound.scale))**2 + ((dx*s+dz*c)/(.83*mound.scale))**2;
      height += Math.max(0, 1-radial)**2 * .43 * mound.scale;
    }
    return Math.min(height, 2.9);
  }
  let qualityChoice: QualityChoice = "auto";
  let qualityLevel: QualityLevel = "medium";
  let sampledFrames = 0;
  let sampledTime = 0;
  const vivid = { value: 0 };
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  const scene = new T.Scene();
  scene.background = new T.Color("#071211");
  scene.fog = new T.FogExp2("#163531", .057);
  const disposeRoom = lightWithRoom(renderer, scene, .37);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const camera = new T.PerspectiveCamera(37, 1, .005, 65);
  const center = new T.Vector3(0, 1.8, 0);
  const light = new T.DirectionalLight("#fff0d5", 3.45);
  light.position.set(-2.8, 11, 2.3);
  light.castShadow = true;
  light.shadow.mapSize.set(1536, 1536);
  Object.assign(light.shadow.camera, { left: -7.5, right: 7.5, top: 5, bottom: -5, near: .5, far: 24 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias = -.00035;
  light.shadow.normalBias = .028;
  light.shadow.radius = 3;
  scene.add(light, new T.HemisphereLight("#99c3ac", "#362819", .52));
  const rim = new T.DirectionalLight("#4ac9bb", .86);
  rim.position.set(6, 3, -5);
  scene.add(rim);

  const frameBox = new T.BoxGeometry(span, 4.5, depth);
  const geometry = {
    floor: substrateGeometry(),
    rock: stoneGeometry(22),
    rockFragment: stoneGeometry(5),
    gravel: new T.IcosahedronGeometry(1, 0),
    fern: leafGeometry("fern"),
    anubias: leafGeometry("anubias"),
    red: leafGeometry("red"),
    stem: stalkGeometry(),
    water: new T.PlaneGeometry(span, depth, 36, 18),
    selection: new T.RingGeometry(.52, .58, 42),
    shadow: new T.CircleGeometry(1, 24),
    glass: new T.PlaneGeometry(1, 1),
    edge: new T.EdgesGeometry(frameBox),
  };
  frameBox.dispose();
  const palette: Record<PlantKind, [string, string, string]> = {
    fern: ["#346941", "#67994d", "#b2c977"],
    anubias: ["#255845", "#39815d", "#71a575"],
    red: ["#613d36", "#aa5548", "#dc9572"],
  };
  const surfaceLoader = new T.TextureLoader();
  const surfaceReady: Promise<void>[] = [];
  function surfaceMap(file: string, color: boolean, x = 1, y = 1) {
    let finish!: () => void;
    surfaceReady.push(new Promise<void>(resolve => { finish = resolve; }));
    const map = surfaceLoader.load(import.meta.env.BASE_URL + "aquarium-surface/" + file,
      () => { finish(); if (!disposed) paint(); }, undefined, finish);
    if (color) map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = x > 1 || y > 1 ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    map.repeat.set(x, y);
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return map;
  }
  function leafPhoto(file: string, u: number, v: number, width: number, height: number) {
    const texture = surfaceMap(file, true);
    texture.offset.set(u, 1 - v - height);
    texture.repeat.set(width, height);
    return texture;
  }
  const surfaces = {
    gravelColor: surfaceMap("gravel-color.webp", true, 8, 4),
    gravelNormal: surfaceMap("gravel-normal.webp", false, 8, 4),
    rockColor: surfaceMap("rock-color.webp", true, 2, 2),
    rockNormal: surfaceMap("rock-normal.webp", false, 2, 2),
    anubias: surfaceMap("anubias-color.webp", true),
    java: leafPhoto("java-photo.jpg", .438, .505, .043, .061),
    rotala: leafPhoto("rotala-photo.jpg", .548, .351, .071, .062),
    crypt: leafPhoto("crypt-photo.jpg", .556, .296, .053, .045),
  };
  const materials = {
    sand: new T.MeshStandardMaterial({
      color: "#918373", roughness: .93, map: surfaces.gravelColor,
      normalMap: surfaces.gravelNormal, normalScale: new T.Vector2(.54, .54),
    }),
    rock: new T.MeshStandardMaterial({
      vertexColors: true, roughness: .83,
    }),
    gravel: new T.MeshStandardMaterial({ roughness: .98, flatShading: true }),
    wood: new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .71, clearcoat: .26, clearcoatRoughness: .54 }),
    stem: new T.MeshStandardMaterial({ color: "#608343", roughness: .77 }),
    ring: new T.MeshBasicMaterial({ color: "#d9f3ae", side: T.DoubleSide }),
    shadow: new T.MeshBasicMaterial({ color: "#160f0b", transparent: true, opacity: .43, depthWrite: false }),
    water: new T.MeshPhongMaterial({ color: "#59c5b1", specular: "#c2f0df", shininess: 110, transparent: true, opacity: .24, side: T.DoubleSide, depthWrite: false }),
    glass: new T.MeshBasicMaterial({ color: "#79d0bc", transparent: true, opacity: .035, side: T.DoubleSide, depthWrite: false }),
    edge: new T.LineBasicMaterial({ color: "#85c7b8", transparent: true, opacity: .47 }),
  };
  const leafMaterials = Object.fromEntries(Object.entries(palette).map(([kind, colors]) => [
    kind, colors.map((color, index) => new T.MeshPhysicalMaterial({
      color: kind === "anubias" ? ["#d1dfb5", "#f1f5d6", "#b2c79c"][index] : color,
      map: kind === "anubias" ? surfaces.anubias : null,
      roughness: kind === "anubias" ? .43 : .54, vertexColors: true, side: T.DoubleSide,
      thickness: kind === "anubias" ? .11 : .065, sheen: .55, sheenRoughness: .72,
      sheenColor: new T.Color(kind === "red" ? "#bc5b54" : "#7da859"),
    })),
  ])) as Record<PlantKind, T.MeshPhysicalMaterial[]>;
  const waterTime = { value: 0 };
  for (const [kind, leaves] of Object.entries(leafMaterials)) for (const material of leaves) {
    material.onBeforeCompile = shader => {
      shader.uniforms.leafTime = waterTime;
      shader.uniforms.leafTint = { value: new T.Color(kind === "red" ? "#ef625e" : "#9ecd48") };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 bladeUv;\nuniform float leafTime;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          bladeUv = uv;
          float tipFlex = uv.x * uv.x;
          vec3 anchor = modelMatrix[3].xyz;
          transformed.y += tipFlex * sin(leafTime * 1.4 + anchor.x * .68 + anchor.y * 1.6 - uv.x * 3.7) * .26;
          transformed.z += tipFlex * (uv.y - .5) * cos(leafTime * 1.11 + anchor.z * 1.9 - uv.x * 5.1) * .16;
        `);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 bladeUv;\nuniform vec3 leafTint;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          float flank = abs(bladeUv.y - .5) * 2.0;
          float midrib = 1.0 - smoothstep(.013, .057, flank);
          float veins = pow(.5 + .5 * cos((bladeUv.x - flank * .18) * 73.0), 16.0);
          float browning = smoothstep(.85,.99, flank) * smoothstep(.63,.95, sin(bladeUv.x * 39.0));
          diffuseColor.rgb *= .70 + bladeUv.x * .26 + midrib * .22 + veins * .14;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.14,.091,.028), browning * .34);
        `)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          vec3 above = normalize((viewMatrix * vec4(-.35, .93, .30, 0.0)).xyz);
          float through = pow(max(0.0, dot(-normal, above)), 1.8);
          totalEmissiveRadiance += leafTint * through * (.04 + bladeUv.x * .18)
            * (1.0 - smoothstep(.03, .13, abs(bladeUv.y - .5)) * -.30);
        `);
    };
  }
  const hardscapeGeometries: T.BufferGeometry[] = [];
  const hardscape: SwimObstacle[] = [];
  let obstacles: SwimObstacle[] = [];
  function lightHabitat(material: T.MeshStandardMaterial) {
    material.onBeforeCompile = shader => projectWaterCaustics(shader, waterTime, .62);
  }
  lightHabitat(materials.sand);
  materials.wood.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 barkPoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nbarkPoint = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 barkPoint;")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        vec3 barkWeight = pow(abs(normalize(vNormal)),vec3(4.0));
        barkWeight /= max(.0001,barkWeight.x+barkWeight.y+barkWeight.z);
        vec3 ridges = sin(barkPoint.zyx * vec3(89.,121.,106.) + sin(barkPoint.yxz * 18.) * 1.4);
        float bark = dot(ridges,barkWeight);
        diffuseColor.rgb *= .84 + .16 * bark;
        roughnessFactor *= .94 + .085 * bark;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 barkDx = dFdx(-vViewPosition), barkDy = dFdy(-vViewPosition);
        vec3 gradX = cross(barkDy,normal), gradY = cross(normal,barkDx);
        float determinant = dot(barkDx,gradX);
        normal = normalize(max(abs(determinant),1e-9)*normal
          - sign(determinant)*.0018*(dFdx(bark)*gradX+dFdy(bark)*gradY));`);
    projectWaterCaustics(shader, waterTime, .50);
  };
  materials.rock.onBeforeCompile = shader => {
    shader.uniforms.stoneColor = { value: surfaces.rockColor };
    shader.uniforms.stoneNormal = { value: surfaces.rockNormal };
    shader.uniforms.mossTint = { value: new T.Color("#1d3818") };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 stonePoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvec4 stoneLocal = vec4(position,1.0);\n#ifdef USE_INSTANCING\nstoneLocal = instanceMatrix * stoneLocal;\n#endif\nstonePoint = (modelMatrix * stoneLocal).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 stonePoint;
        uniform sampler2D stoneColor, stoneNormal;
        uniform vec3 mossTint;
        vec3 projectedStone(sampler2D source, vec3 p, vec3 w) {
          return texture2D(source,p.zy).rgb*w.x + texture2D(source,p.xz).rgb*w.y
            + texture2D(source,p.xy).rgb*w.z;
        }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        vec3 stoneUp = inverseTransformDirection(normalize(vNormal),viewMatrix);
        vec3 stoneWeight = pow(abs(stoneUp),vec3(5.0));
        stoneWeight /= max(.0001,stoneWeight.x + stoneWeight.y + stoneWeight.z);
        vec3 stoneUv = stonePoint * 2.1;
        vec3 grainColor = projectedStone(stoneColor,stoneUv,stoneWeight);
        float oil = dot(grainColor,vec3(.299,.587,.114));
        float strataShade = 1.0-smoothstep(.2,.43,dot(diffuseColor.rgb,vec3(.333333)));
        float growth = sin(stonePoint.x*7.4 + sin(stonePoint.z*8.3)) * cos(stonePoint.z*9.1-stonePoint.y*5.3);
        float moss = smoothstep(.65,.89,stoneUp.y)*smoothstep(.02,.66,growth);
        diffuseColor.rgb *= mix(vec3(.36),grainColor*1.93,.76);
        diffuseColor.rgb = mix(diffuseColor.rgb,mossTint*(.69+oil*1.7),moss*.83);
        roughnessFactor = mix(clamp(.59 + oil*.33 - strataShade*.12,.5,.95),.96,moss);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 nx = texture2D(stoneNormal,stoneUv.zy).xy*2.0-1.0;
        vec2 ny = texture2D(stoneNormal,stoneUv.xz).xy*2.0-1.0;
        vec2 nz = texture2D(stoneNormal,stoneUv.xy).xy*2.0-1.0;
        vec3 grainNormal = vec3(0.,nx.y,nx.x)*stoneWeight.x
          + vec3(ny.x,0.,ny.y)*stoneWeight.y + vec3(nz.x,nz.y,0.)*stoneWeight.z;
        normal = normalize(normal + mat3(viewMatrix)*grainNormal*(.39+.12*moss));`);
    projectWaterCaustics(shader, waterTime, .43);
  };
  materials.glass.onBeforeCompile = shader => {
    shader.uniforms.glassTime = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 panePoint;\nvarying float paneAngle;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        panePoint = position.xy;
        vec3 paneEye = normalize(-(modelViewMatrix * vec4(position, 1.0)).xyz);
        paneAngle = abs(dot(paneEye, normalize(mat3(modelViewMatrix) * vec3(0., 0., 1.))));
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 panePoint;\nvarying float paneAngle;\nuniform float glassTime;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float rimLight = pow(1.0 - clamp(paneAngle, 0.0, 1.0), 3.0);
        float stain = smoothstep(.57, .85, sin(panePoint.x * 38.0 + sin(panePoint.y * 41.0))
          * sin(panePoint.y * 25.0 - panePoint.x * 29.0));
        float waterline = 1.0 - smoothstep(.004, .021, abs(panePoint.y - .47 + sin(panePoint.x * 19.0 + glassTime * .6) * .005));
        diffuseColor.rgb *= mix(vec3(.73, .83, .58), vec3(1., 1.16, 1.13), rimLight);
        diffuseColor.a *= .42 + rimLight * 2.1 + stain * .54 + waterline * 1.1;
      `);
  };

  materials.shadow.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 contactUv;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ncontactUv = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 contactUv;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.a *= 1.0 - smoothstep(.16, .50, length(contactUv - .5));
      `);
  };
  function contactShadow(x: number, z: number, rx: number, rz: number) {
    const surface = new T.PlaneGeometry(2, 2, 8, 8);
    const positions = surface.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
      const px = x + positions.getX(i) * rx;
      const pz = z - positions.getY(i) * rz;
      positions.setXYZ(i, px, substrateHeight(px, pz) + .014, pz);
    }
    return mesh(surface, materials.shadow, scene, 0, 0, 0);
  }

  function mesh(g: T.BufferGeometry, m: T.Material, parent: T.Object3D, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    const object = new T.Mesh(g, m);
    object.position.set(x, y, z);
    object.scale.set(sx, sy, sz);
    parent.add(object);
    return object;
  }

  const floorMesh = mesh(geometry.floor, materials.sand, scene, 0, 0, 0);
  floorMesh.receiveShadow = true;
  const transform = new T.Object3D();
  const gravel = new T.InstancedMesh(geometry.gravel, materials.gravel, 750);
  const gravelColors = ["#514439", "#776952", "#96886a", "#b5a381"].map(hex => new T.Color(hex));
  for (let i = 0; i < gravel.count; i++) {
    const size = .012 + sample(i + 1500) ** 2 * .115;
    const x = (sample(i + 40) - .5) * 11.84;
    const z = (sample(i + 810) - .5) * 5.86;
    transform.position.set(x, substrateHeight(x, z) - size * .15, z);
    transform.rotation.set(sample(i + 125) * 3, i * 2.4, 0);
    transform.scale.set(size * 1.15, size * .55, size);
    transform.updateMatrix();
    gravel.setMatrixAt(i, transform.matrix);
    gravel.setColorAt(i, gravelColors[i % gravelColors.length]);
  }
  scene.add(gravel);

  const plantSurfaces: T.Mesh[] = [];
  materials.wood.name = "Aquascape driftwood";
  let disposeAquascape = () => {};
  let rockObstacles: SwimObstacle[] = [];
  let fixedRockMeshes: T.Mesh[] = [];
  function buildRockCluster(settings: ScapeSettings, root: T.Group) {
    const sites = [[2.26, -1.42, 1.49], [3.58, -.78, .89], [1.78, -.55, .64], [-3.68, -.77, .92]];
    const rocks: T.Mesh[] = [];
    rockObstacles = [];
    const shadows: T.Mesh[] = [];
    const jitter = (i: number) => sample(settings.seed + i);
    const lean = -.24 + jitter(3) * .11;
    for (const [index, [x, z, size]] of sites.entries()) {
      const px = x + (jitter(index + 10) - .5) * .52;
      const pz = z + (jitter(index + 15) - .5) * .40;
      const scale = size * (settings.preset === "iwagumi" ? 1.15 : settings.preset === "dutch" ? .84 : 1);
      sites[index] = [px, pz, scale];
      const base = substrateHeight(px, pz);
      const rock = mesh(geometry.rock, materials.rock, root, px, base + scale * .23, pz,
        scale * .83, scale, scale * .71);
      rock.castShadow = rock.receiveShadow = true;
      rock.rotation.set(.12, .38 + (jitter(index + 25) - .5) * .45, lean);
      rocks.push(rock);
      shadows.push(contactShadow(px, pz, scale, scale * .84));
      rockObstacles.push({ x: px, z: pz, radius: scale * .77, bottom: base, top: base + scale * 1.14 });
    }
    const fragments = new T.InstancedMesh(geometry.rockFragment, materials.rock, settings.rocks - sites.length);
    fragments.castShadow = fragments.receiveShadow = true;
    for (let i = 0; i < fragments.count; i++) {
      const [x, z, scale] = sites[i % sites.length];
      const angle = i * 2.39996 + jitter(i + 33) * .56;
      const radius = scale * (.76 + jitter(i + 63) * .50);
      const trail = i % 5 === 0;
      const pz = trail ? -1.25 + jitter(i + 145) * 3.9 : z + Math.sin(angle) * radius;
      const px = trail ? .74 * Math.sin(pz * 1.26 - .25) + .18 * pz + (i % 2 ? 1 : -1) * (.78 + jitter(i + 153) * .20)
        : x + Math.cos(angle) * radius;
      const size = .073 + jitter(i + 99) ** 2 * .23;
      transform.position.set(px, substrateHeight(px, pz) + size * .11, pz);
      transform.rotation.set(.12, angle, lean);
      transform.scale.set(size * 1.24, size * .65, size * .81);
      transform.updateMatrix();
      fragments.setMatrixAt(i, transform.matrix);
      shadows.push(contactShadow(px, pz, size * 1.12, size * .84));
    }
    root.add(fragments);
    return { sites, rocks, dispose() {
      fragments.dispose();
      for (const shadow of shadows) { shadow.removeFromParent(); shadow.geometry.dispose(); }
    } };
  }

  function branch(points: [number, number, number][], radius: number, tip: number, parent = scene as T.Object3D, owned = hardscapeGeometries) {
    const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) =>
      new T.Vector3(x, y + (parent === scene ? substrateHeight(x, z) * .63 : 0), z)));
    const segments = 44, sides = 23;
    const tube = new T.TubeGeometry(curve, segments, radius, sides, false);
    const positions = tube.getAttribute("position");
    const colors: number[] = [];
    const dark = new T.Color("#23160f"), light = new T.Color("#805132"), color = new T.Color();
    for (let ring = 0; ring <= segments; ring++) {
      const t = ring / segments;
      const origin = curve.getPointAt(t);
      for (let side = 0; side <= sides; side++) {
        const i = ring * (sides + 1) + side;
        const angle = side * Math.PI * 2 / sides;
        const grain = Math.sin(angle * 5 + t * 6) * .62 + Math.cos(angle * 3 - t * 12) * .38;
        const thickness = (1 - t) ** 1.15 * (1 - tip) + tip;
        const barkRib = Math.sin(angle * 9 + Math.sin(t * 13) * .78);
        const taper = thickness * (1 + grain * .24 + barkRib * .088);
        positions.setXYZ(i, origin.x + (positions.getX(i) - origin.x) * taper,
          origin.y + (positions.getY(i) - origin.y) * taper, origin.z + (positions.getZ(i) - origin.z) * taper);
        const split = Math.pow(Math.max(0, Math.sin(angle * 9 + Math.sin(t * 13) * .8)), 13);
        color.copy(dark).lerp(light, .44 + grain * .39).multiplyScalar(1 - split * .42).toArray(colors, i * 3);
      }
    }
    tube.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    tube.computeVertexNormals();
    if (parent === scene && radius >= .15) {
      for (let step = 0; step <= 6; step++) {
        const t = step / 6;
        const pos = curve.getPointAt(t);
        const thickness = radius * ((1 - t) * (1 - tip) + tip);
        hardscape.push({ x: pos.x, z: pos.z, radius: thickness,
          bottom: pos.y - thickness, top: pos.y + thickness });
      }
    }
    owned.push(tube);
    const branch = mesh(tube, materials.wood, parent, 0, 0, 0);
    if (parent === scene) plantSurfaces.push(branch);
    branch.castShadow = branch.receiveShadow = true;
    return curve;
  }

  branch([[-3.58, .12, -.83], [-2.68, .29, -.96], [-2.27, 1.02, -1.11], [-1.85, 1.76, -1.42], [-1.26, 2.66, -1.61], [-1.17, 3.18, -1.78]], .44, .045);
  branch([[-2.33, .99, -1.09], [-1.75, 1.42, -1.04], [-.74, 1.76, -1.37], [.29, 1.9, -1.63], [1.22, 2.13, -1.79]], .22, .06);
  branch([[-1.93, 1.62, -1.38], [-2.45, 1.95, -1.7], [-3.14, 2.44, -1.87], [-3.4, 2.68, -1.93]], .15, .06);
  branch([[-2.76, .23, -.99], [-2.15, .18, -.45], [-1.52, .11, .2], [-.66, .075, .65]], .24, .04);
  branch([[-2.87, .22, -.91], [-3.06, .12, -.26], [-3.99, .07, .47]], .18, .045);
  branch([[.12, 1.87, -1.61], [.5, 2.16, -1.47], [.89, 2.39, -1.51]], .081, .04);

  const water = mesh(geometry.water, materials.water, scene, 0, 4.48, 0);
  water.rotation.x = -Math.PI / 2;
  const edges = new T.LineSegments(geometry.edge, materials.edge);
  edges.position.y = 2.25;
  scene.add(edges);
  for (const side of [-1, 1]) {
    mesh(geometry.glass, materials.glass, scene, 0, 2.25, side * depth / 2, span, 4.5, 1);
    mesh(geometry.glass, materials.glass, scene, side * span / 2, 2.25, 0, depth, 4.5, 1).rotation.y = Math.PI / 2;
  }

  const plantModels = new Map<string, { kind: PlantKind; root: T.Group; contact?: T.Mesh }>();
  const selection = mesh(geometry.selection, materials.ring, scene, 0, .023, 0);
  selection.rotation.x = -Math.PI / 2;
  selection.visible = false;
  function makePlant(kind: PlantKind, stems = 7, seed = 0) {
    const plant = new T.Group();
    const broad = kind === "anubias";
    const colors = leafMaterials[kind];
    for (let stem = 0; stem < stems; stem++) {
      const angle = stem * 2.39996 + sample(stem + 414 + seed) * .92;
      const height = (broad ? .57 : 1.14) + sample(stem + 58 + seed) * (broad ? .49 : .65);
      const spread = .45 + stem % 3 * .13;
      const end = new T.Vector3(Math.cos(angle) * spread, height, Math.sin(angle) * spread);
      const stalk = mesh(geometry.stem, materials.stem, plant, 0, 0, 0, 1, end.length(), 1);
      stalk.quaternion.setFromUnitVectors(up, end.clone().normalize());
      for (let level = 1; level <= (broad ? 1 : 6); level++) {
        const f = broad ? 1 : (level + sample(stem * 8 + level) * .44) / 7;
        const attachment = new T.Vector3(stalkBend(f), end.length() * f, 0).applyQuaternion(stalk.quaternion);
        for (const side of broad ? [1] : [-1, 1]) {
          const leafAngle = angle + (broad ? .13 : side * (.45 + sample(stem + level * 17) * .53));
          const length = broad ? .27 + sample(stem + 70) * .16 : .33 * (1.25 - f * .50);
          const leaf = mesh(geometry[kind], colors[kind === "red" && level > 4 ? 2 : (level + stem) % colors.length], plant,
            attachment.x + Math.cos(leafAngle) * length * (broad ? .91 : .65), attachment.y + .024,
            attachment.z + Math.sin(leafAngle) * length * (broad ? .91 : .65), length, broad ? .085 : .05, broad ? .16 : kind === "fern" ? .051 : .095);
          leaf.rotation.set((sample(stem + level * 9) - .5) * .47, -leafAngle, broad ? .05 + sample(stem + 553) * .40 : .21 + f * .36);
        }
      }
    }
    return plant;
  }

  const litter = new T.InstancedMesh(geometry.anubias, new T.MeshStandardMaterial({
    color: "#624229", roughness: .9, side: T.DoubleSide, vertexColors: true,
  }), 38);
  const leafColor = new T.Color();
  for (let i = 0; i < litter.count; i++) {
    const x = (sample(i + 250) - .5) * 10.7;
    const z = (sample(i + 811) - .5) * 5.4;
    const size = .035 + sample(i + 831) * .085;
    transform.position.set(x, substrateHeight(x, z) + .012, z);
    transform.rotation.set(.16, i * 2.4, .03);
    transform.scale.set(size, size * .32, size * .41);
    transform.updateMatrix();
    litter.setMatrixAt(i, transform.matrix);
    litter.setColorAt(i, leafColor.set(i % 3 ? "#ceaa74" : "#77814b"));
  }
  scene.add(litter);

  const fishModels = createGlbFishLibrary(vivid, waterTime);
  renderer.transmissionResolutionScale = .43;
  type Fish = { model: T.Group; id: string;
    asset?: Awaited<ReturnType<typeof fishModels.build>>; kind: FishKind; motion: Swimmer; energy: number };
  const fish = new Map<FishKind, Fish[]>();
  let school: Fish[] = [];
  let swimmers: Swimmer[] = [];
  let heldFish: Fish | undefined;
  let highlightedFish: string | null = null;
  const queuedFish = new Map<FishKind, [number, number, number][]>();
  const waterBounds = new T.Box3(new T.Vector3(-span/2+.18,.18,-depth/2+.18),
    new T.Vector3(span/2-.18,4.25,depth/2-.18));
  const swimStep = createSwimSimulation(span / 2, depth / 2, aquariumSizeCm.height * unitsPerCm, substrateHeight);
  let disposed = false;
  function makeFish(kind: FishKind, index: number, school: number): Fish {
    const model = new T.Group();
    const profile = fishSpecies[kind];
    model.scale.setScalar(profile.lengthCm * unitsPerCm * (.94 + (index % 7) * .02));
    scene.add(model);
    const start = createSwimRoute(school, index, profile.speed, profile.layer, profile.lengthCm)(0);
    const forward = new T.Vector3(start.vx, start.vy, start.vz).normalize();
    if (forward.lengthSq() < .1) forward.set(1, 0, 0);
    const motion = {
      position: new T.Vector3(start.x, start.y, start.z), forward,
      velocity: forward.clone().multiplyScalar(kind === "gold" ? .38 : .56),
      acceleration: new T.Vector3(), steering: new T.Vector3(), radius: model.scale.x * .52,
      bodyRadius: model.scale.x * Math.max(fishWidthRatio(kind) * .56, profile.shape[1] / profile.shape[0] * .48),
      species: kind, gold: kind === "gold" || ["Betta", "Ông tiên", "Cá đĩa", "Phượng hoàng"].includes(profile.group),
      seed: (school + 1) * 1.83 + index * 2.37,
      phase: start.tailPhase, effort: .25,
    };
    model.rotation.set(0, Math.atan2(-forward.z, forward.x), 0);
    const entry: Fish = { model, kind, motion, id: crypto.randomUUID(), energy: 1 };
    void fishModels.build(kind).then(asset => {
      if (disposed || !model.parent) { asset.dispose(); return; }
      asset.group.scale.multiplyScalar(1 / profile.lengthCm);
      model.add(asset.group);
      entry.asset = asset;
      if (paused) paint();
    }).catch(error => { if (!disposed) console.error("Unable to load fish GLB", kind, error); });
    return entry;
  }

  function bubbleSprite() {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 32;
    const ctx = sprite.getContext("2d");
    if (ctx) {
      const rim = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
      rim.addColorStop(0, "rgba(180,216,207,.08)");
      rim.addColorStop(.68, "rgba(190,230,220,.12)");
      rim.addColorStop(.83, "rgba(215,250,240,.85)");
      rim.addColorStop(1, "rgba(210,252,245,0)");
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = "rgba(245,255,255,.9)";
      ctx.beginPath();
      ctx.ellipse(11, 10, 3.8, 2.2, -.6, 0, Math.PI * 2);
      ctx.fill();
    }
    return new T.CanvasTexture(sprite);
  }
  const bubbleTexture = bubbleSprite();
  const bubbles = new T.BufferGeometry();
  const bubblePositions = new Float32Array(72 * 3);
  const bubbleBuffer = new T.BufferAttribute(bubblePositions, 3);
  bubbles.setAttribute("position", bubbleBuffer);
  const bubbleMaterial = new T.PointsMaterial({ color: "#e3f8f2", map: bubbleTexture, size: .043, transparent: true, opacity: .62, depthWrite: false });
  const spawnRingGeometry = new T.RingGeometry(.72, 1, 36);
  const splashPoints = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(
    Array.from({ length: 24 }, (_, i) => (sample(i + 33) - .5) * .46), 3));
  const spawnRings: { mesh: T.Mesh<T.RingGeometry,T.MeshBasicMaterial>; pearls: T.Points; start: number }[] = [];
  function splash(position: T.Vector3, subtle = false) {
    const material = new T.MeshBasicMaterial({ color: "#b4f5df", side: T.DoubleSide, depthWrite: false, transparent: true });
    const mesh = new T.Mesh(spawnRingGeometry, material);
    mesh.position.copy(position);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(.13);
    mesh.visible = !subtle;
    scene.add(mesh);
    const pearls = new T.Points(splashPoints, bubbleMaterial);
    pearls.position.copy(position);
    pearls.scale.setScalar(subtle ? .045 : .12);
    scene.add(pearls);
    spawnRings.push({ mesh, pearls, start: elapsed });
  }
  const creatureGhost = new T.Mesh(new T.SphereGeometry(.19, 20, 14),
    new T.MeshBasicMaterial({ color: "#9ce4e2", transparent: true, opacity: .48, depthWrite: false }));
  creatureGhost.scale.set(1.6,.60,.55);
  creatureGhost.visible = false;
  scene.add(creatureGhost);
  const points = new T.Points(bubbles, bubbleMaterial);
  points.frustumCulled = false;
  scene.add(points);

  function createScapeObject(kind: ScapeItemKind, parent: T.Object3D, ghost = false) {
    const root = new T.Group();
    parent.add(root);
    const owned: T.BufferGeometry[] = [];
    let disposePlant = () => {};
    let shrimpPose: ((time: number, stride: number, grazing: boolean, swimming: boolean, escape?: boolean, distance?: number) => void) | undefined;
    const asset = cloneScapeAsset(kind, waterTime);
    if (asset) { root.add(asset.root); disposePlant = asset.dispose; shrimpPose = asset.pose; }
    else if (kind === "mound") {
      const shape = new T.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
      owned.push(shape);
      mesh(shape, materials.sand, root, 0, 0, 0, 1.15, .43, .83);
    } else if (isShrimp(kind)) {
      const shrimp = createShrimp(kind,root);
      shrimpPose = shrimp.pose;
      disposePlant = shrimp.dispose;
    } else if (kind === "snail") {
      const skin = new T.MeshPhysicalMaterial({ color: "#865226",
        roughness: .34, clearcoat: .48 });
      const dark = new T.MeshStandardMaterial({ color: "#291b14", roughness: .6 });
      const sphere = new T.SphereGeometry(1, 20, 12);
      owned.push(sphere);
      disposePlant = () => { skin.dispose(); dark.dispose(); };
      const oval = (x: number,y: number,z: number,a: number,b: number,c: number, m: T.Material = skin) =>
        mesh(sphere,m,root,x,y,z,a,b,c);
        oval(.046,.036,0,.17,.036,.081,dark);
        oval(-.029,.122,0,.139,.113,.115);
        for (const side of [-1,1]) oval(.17,.075,side*.035,.007,.042,.008,dark).rotation.z=-.44;
        skin.onBeforeCompile = shader => {
          shader.vertexShader = shader.vertexShader
            .replace("#include <common>","#include <common>\nvarying vec3 shellPoint;")
            .replace("#include <begin_vertex>","#include <begin_vertex>\nshellPoint=position;");
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>","#include <common>\nvarying vec3 shellPoint;")
            .replace("#include <color_fragment>",`#include <color_fragment>
              diffuseColor.rgb *= mix(.30,1.24,smoothstep(.02,.22,sin(shellPoint.x*24.+shellPoint.y*5.+shellPoint.z*3.)));`);
        };
    } else if (kind === "wood") {
      branch([[-.56,.12,0],[-.13,.28,.01],[.22,.62,-.13],[.58,1.03,-.20]], .17, .07, root, owned);
      branch([[.11,.51,-.07],[-.06,.76,.06],[-.35,.96,.18]], .09, .08, root, owned);
      branch([[-.31,.24,0],[-.10,.25,.27],[.35,.38,.38]], .10, .05, root, owned);
    } else if (kind === "seiryu" || kind === "rock" || kind === "pebble") {
      const shape = kind === "seiryu" ? [.88, 1.08, .64] : kind === "rock" ? [.51,.53,.43] : [.27,.13,.19];
      const body = kind === "pebble" ? new T.SphereGeometry(1, 24, 16) : geometry.rock;
      if (kind === "pebble") {
        const colors = Array.from({ length: body.getAttribute("position").count * 3 }, () => .53);
        body.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
        owned.push(body);
      }
      const stone = mesh(body, materials.rock, root, 0, shape[1] * .84, 0, shape[0], shape[1], shape[2]);
      stone.rotation.z = kind === "pebble" ? 0 : -.22;
      stone.castShadow = stone.receiveShadow = true;
    } else {
      disposePlant = createAquascape(root, [], [], () => 0, waterTime, surfaces, bubbleMaterial, defaultScape, kind);
    }
    const ghostMaterial = ghost ? new T.MeshStandardMaterial({
      color: "#9ce2c7", transparent: true, opacity: .42, depthWrite: false, side: T.DoubleSide,
    }) : null;
    if (ghostMaterial) root.traverse(object => {
      if (object instanceof T.Mesh) { object.material = ghostMaterial; object.castShadow = false; }
    });
    const bounds = new T.Box3().setFromObject(root);
    const size = bounds.getSize(new T.Vector3());
    return { root, bounds, size, shrimpPose, dispose() {
      disposePlant();
      owned.forEach(geometry => geometry.dispose());
      ghostMaterial?.dispose();
      root.removeFromParent();
    } };
  }
  type ScapeObject = ReturnType<typeof createScapeObject>;
  const placed = new Map<string, ScapeObject & { item: PlacedScapeItem; energy: number; nextSurface: number; contact?: number; normal?: T.Vector3 }>();
  const shrimpStates = new WeakMap<T.Group, {
    mode: ShrimpMotion; cycle: number; escapeUntil: number; nextEscape: number;
    heading: T.Vector3; normal: T.Vector3; contact: T.Vector3;
    walking: boolean; nextStep: number; traveled: number; nextCrumb: number; turn: number;
  }>();
  const shrimpProbe = new T.Raycaster();
  const shrimpOffset = new T.Vector3();
  const shrimpTangent = new T.Vector3();
  const shrimpSide = new T.Vector3();
  const shrimpBasis = new T.Matrix4();
  const shrimpInstanceFrame = new T.Matrix4();
  const shrimpPrevious = new T.Vector3();
  const shrimpMouth = new T.Vector3();
  const shrimpWalkSurfaces: T.Object3D[] = [];
  let broadPlantSurfaces: T.Object3D[] = [];
  let cursorMovedAt = -Infinity;
  const cursorRay = new T.Ray();
  let ghost: (ScapeObject & { kind: ScapeItemKind }) | undefined;
  let selectedScape: string | null = null;
  let movingScapeId: string | null = null;
  const mountingNormal = new T.Vector3();
  const rotationAxis = new T.Quaternion();
  const selectionBox = new T.Box3();
  const highlight = new T.Box3Helper(selectionBox, 0xb8edb0);
  highlight.visible = false;
  scene.add(highlight);
  function applyScapePose(object: ScapeObject, item: ScapePose & { rotation: number; scale: number }) {
    mountingNormal.fromArray(item.normal).normalize();
    object.root.quaternion.setFromUnitVectors(up, mountingNormal)
      .multiply(rotationAxis.setFromAxisAngle(up, item.rotation));
    object.root.scale.setScalar(item.scale);
    object.root.position.fromArray(item.position).addScaledVector(mountingNormal,
      (-object.bounds.min.y - object.size.y * .10) * item.scale);
    const bounds = new T.Box3().setFromObject(object.root);
    for (const [axis, limit] of [["x", span / 2], ["z", depth / 2]] as const) {
      const low = -limit - bounds.min[axis], high = limit - bounds.max[axis];
      object.root.position[axis] += Math.max(low, Math.min(high, 0));
    }
    object.root.position.y -= Math.max(0, bounds.max.y - 4.42);
    object.root.updateMatrixWorld(true);
  }
  function syncHighlight() {
    const object = selectedScape ? placed.get(selectedScape) : undefined;
    const creature = highlightedFish ? school.find(item => item.id === highlightedFish) : undefined;
    highlight.visible = Boolean(object || creature);
    if (object) selectionBox.setFromObject(object.root).expandByScalar(.025);
    else if (creature) selectionBox.setFromCenterAndSize(creature.motion.position,
      new T.Vector3().setScalar(creature.motion.radius * 2.35));
  }
  function updateTerrain(nextMounds: PlacedScapeItem[]) {
    if (nextMounds.length === mounds.length && nextMounds.every((item, i) => item === mounds[i])) return;
    mounds = nextMounds;
    const position = geometry.floor.getAttribute("position");
    for (let i = 0; i < position.count; i++) if (position.getY(i) > -.30) {
      position.setY(i, substrateHeight(position.getX(i), position.getZ(i)));
    }
    position.needsUpdate = true;
    geometry.floor.computeVertexNormals();
    geometry.floor.computeBoundingBox();
    geometry.floor.computeBoundingSphere();
  }
  function setPlacedScape(items: PlacedScapeItem[], selected: string | null) {
    movingScapeId = null;
    const nextMounds = items.filter(item => item.kind === "mound");
    updateTerrain(nextMounds);
    const ids = new Set(items.map(item => item.id));
    for (const [id, object] of placed) if (!ids.has(id)) {
      object.dispose();
      placed.delete(id);
    }
    for (const item of items) {
      let object = placed.get(item.id);
      if (!object || object.item.kind !== item.kind) {
        object?.dispose();
        object = { ...createScapeObject(item.kind, scene), item, energy: 1, nextSurface: 0 };
        placed.set(item.id, object);
      }
      const moved = object.item !== item;
      object.item = item;
      if (moved) { shrimpStates.delete(object.root); object.contact = undefined; object.nextSurface = 0; }
      const [x, y, z] = item.position;
      const grounded = item.kind !== "mound" && (!scapeItems[item.kind].epiphyte || y < substrateHeight(x, z));
      if (!isShrimp(item.kind) || moved || object.contact === undefined) applyScapePose(object, grounded ? { ...item, position: [x, substrateHeight(x, z), z] } : item);
      object.root.visible = item.kind !== "mound";
    }
    selectedScape = selected;
    syncHighlight();
    updateObstacles();
    renderer.shadowMap.needsUpdate = true;
    paint();
  }
  function scapePoint(kind: ScapeItemKind, x: number, y: number, ignore?: string): ScapePose | null {
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    pointRay(x, y);
    const targets: T.Object3D[] = [floorMesh];
    if (scapeItems[kind].epiphyte) {
      targets.push(...fixedRockMeshes, ...plantSurfaces);
      for (const [id, object] of placed) if (id !== ignore && scapeItems[object.item.kind].surface) targets.push(object.root);
    }
    const hit = ray.intersectObjects(targets, true).find(hit => hit.face &&
      Math.abs(hit.point.x) < span / 2 && Math.abs(hit.point.z) < depth / 2
      && hit.point.y >= substrateHeight(hit.point.x, hit.point.z) - .12);
    if (!hit?.face) return null;
    const normal = hit.object === floorMesh ? up : hit.face.normal.clone()
      .applyNormalMatrix(new T.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
    const position = hit.point.toArray();
    if (kind === "mound") position[1] = baseSubstrateHeight(position[0], position[2]);
    return { position, normal: normal.toArray() };
  }
  function previewScape(kind: ScapeItemKind | null, pose: ScapePose | null) {
    if (!kind || ghost?.kind !== kind) {
      ghost?.dispose();
      ghost = kind && pose ? { ...createScapeObject(kind, scene, true), kind } : undefined;
    }
    if (ghost) {
      ghost.root.visible = Boolean(pose);
      if (pose) applyScapePose(ghost, { ...pose, rotation: 0, scale: 1 });
    }
    paint();
  }
  function pickScape(x: number, y: number) {
    pointRay(x, y);
    const roots = new Map([...placed].map(([id, item]) => [item.root as T.Object3D, id]));
    const hit = ray.intersectObjects([...roots.keys()], true)[0];
    for (let node: T.Object3D | null | undefined = hit?.object; node; node = node.parent) {
      const id = roots.get(node);
      if (id) return id;
    }
    return null;
  }
  async function scapeThumbnails() {
    await Promise.all([prepareScapeAssets(), ...surfaceReady]);
    if (disposed) return {};

    const studio = new T.Scene();
    const preview = new T.WebGLRenderer({ alpha: true, antialias: true });
    preview.setSize(224, 160, false);
    preview.toneMapping = T.ACESFilmicToneMapping;
    preview.toneMappingExposure = 1.42;
    preview.setClearColor(0, 0);
    const disposeStudio = lightWithRoom(preview, studio, .65);
    const key = new T.DirectionalLight("#fff4d9", 2.8);
    key.position.set(2, 4, 3);
    studio.add(key, new T.HemisphereLight("#e9fff0", "#87927a", 2.15));
    const result = {} as Record<ScapeItemKind, string>;
    try {
      for (const kind of Object.keys(scapeItems) as ScapeItemKind[]) {
        const model = createScapeObject(kind, studio);
        try {
          const center = model.bounds.getCenter(new T.Vector3());
          const camera = new T.OrthographicCamera(-1, 1, 1, -1, .05, 30);
          camera.position.copy(center).add(new T.Vector3(2.4, 1.5, 4.2));
          camera.lookAt(center);
          camera.updateMatrixWorld(true);
          let vertical = .02, horizontal = .02;
          const corner = new T.Vector3();
          for (const x of [model.bounds.min.x, model.bounds.max.x])
            for (const y of [model.bounds.min.y, model.bounds.max.y])
              for (const z of [model.bounds.min.z, model.bounds.max.z]) {
                corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
                vertical = Math.max(vertical, Math.abs(corner.y));
                horizontal = Math.max(horizontal, Math.abs(corner.x));
              }
          const frame = Math.max(vertical, horizontal / 1.4) * 1.09;
          camera.left = -frame * 1.4;
          camera.right = frame * 1.4;
          camera.top = frame;
          camera.bottom = -frame;
          camera.updateProjectionMatrix();
          preview.render(studio, camera);
          result[kind] = preview.domElement.toDataURL();
        } finally { model.dispose(); }
      }
    } finally {
      disposeStudio();
      preview.dispose();
      preview.forceContextLoss();
    }
    return result;
  }
  function updateObstacles() {
    obstacles = [...hardscape, ...rockObstacles];
    for (const object of placed.values()) if (scapeItems[object.item.kind].surface) {
      object.root.traverse(mesh => {
        if (!(mesh instanceof T.Mesh)) return;
        const box = new T.Box3().setFromObject(mesh);
        const center = box.getCenter(new T.Vector3()), dimensions = box.getSize(new T.Vector3());
        obstacles.push({ x: center.x, z: center.z, radius: Math.max(dimensions.x, dimensions.z) * .43,
          bottom: box.min.y, top: box.max.y });
      });
    }
    for (const { kind, root } of plantModels.values()) {
      obstacles.push({ x: root.position.x, z: root.position.z,
        radius: .33, bottom: root.position.y, top: root.position.y + (kind === "anubias" ? .85 : 1.35) });
    }
  }

  let currentScape: ScapeSettings | undefined;
  function setScape(settings: ScapeSettings) {
    if (currentScape && currentScape.preset === settings.preset && currentScape.seed === settings.seed
      && currentScape.rocks === settings.rocks && currentScape.density === settings.density) return;
    currentScape = settings;
    disposeAquascape();
    const rocks = new T.Group();
    scene.add(rocks);
    const cluster = buildRockCluster(settings, rocks);
    fixedRockMeshes = cluster.rocks;
    const disposePlants = createAquascape(scene, [...plantSurfaces, ...cluster.rocks], cluster.sites,
      substrateHeight, waterTime, surfaces, bubbleMaterial, settings);
    const flora = scene.getObjectByName("Layered aquascape");
    broadPlantSurfaces = flora?.children.filter(object => object instanceof T.Mesh && !(object instanceof T.InstancedMesh)) ?? [];
    disposeAquascape = () => { disposePlants(); cluster.dispose(); rocks.removeFromParent(); };
    updateObstacles();
    renderer.shadowMap.needsUpdate = true;
    paint();
  }
  const suspendedCount = 230;
  const suspended = new T.BufferGeometry();
  const suspendedBuffer = new T.BufferAttribute(new Float32Array(suspendedCount * 3), 3);
  const specks = Array.from({ length: suspendedCount }, (_, i) => ({
    x: (sample(i + 1700) - .5) * 10.8, y: .36 + sample(i + 800) * 3.88,
    z: (sample(i + 5400) - .5) * 5.36, phase: sample(i + 6000) * Math.PI * 2,
  }));
  suspended.setAttribute("position", suspendedBuffer);
  const suspendedMaterial = new T.PointsMaterial({
    color: "#cbd8aa", map: bubbleTexture, size: .027, transparent: true, opacity: .25, depthWrite: false,
  });
  const suspension = new T.Points(suspended, suspendedMaterial);
  suspension.frustumCulled = false;
  scene.add(suspension);

  let angle = .24, elevation = .31, zoom = 1, elapsed = 0, previous = 0, frame = 0, paused = true;
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const intersection = new T.Vector3();
  const feedDirection = new T.Vector3();
  const foodGeometry = new T.IcosahedronGeometry(.037,1);
  const pelletMaterial = new T.MeshStandardMaterial({ color: "#75532d", roughness: .85 });
  const flakeMaterial = new T.MeshStandardMaterial({ color: "#c7a264", roughness: .76 });
  const food: { mesh: T.Mesh; type: AquariumFood; age: number; settled: boolean; phase: number; landing: number; remaining: number }[] = [];
  let healthReport: ((health: AquariumHealth) => void) | null = null;
  let lastHealth = "", nextHealth = 0;
  const probe = new T.Raycaster(), probeOrigin = new T.Vector3(), probeDown = new T.Vector3(0,-1,0);
  const normalMatrix = new T.Matrix3();
  function surfaceBelow(x: number, z: number, height: number, foliage = false) {
    const objects: T.Object3D[] = [...fixedRockMeshes, ...plantSurfaces];
    for (const object of placed.values()) if (scapeItems[object.item.kind].surface
      || foliage && !isShrimp(object.item.kind) && !["mound","snail"].includes(object.item.kind)) objects.push(object.root);
    probe.set(probeOrigin.set(x,height,z),probeDown);
    const land = substrateHeight(x,z);
    for (const hit of probe.intersectObjects(objects,true)) {
      if (!hit.face || hit.point.y < land) continue;
      const normal = hit.face.normal.clone().applyNormalMatrix(normalMatrix.getNormalMatrix(hit.object.matrixWorld)).normalize();
      if (normal.y < 0) normal.negate();
      if (normal.y > .18) return { y: hit.point.y, normal };
    }
    return { y: land, normal: up };
  }
  function nearestFood(position: T.Vector3, seek: AquariumFood, reach: number) {
    let nearest: typeof food[number] | undefined;
    let best = reach ** 2;
    for (const item of food) {
      if (item.type !== seek || seek === "pellets" && !item.settled) continue;
      const distance = item.mesh.position.distanceToSquared(position);
      if (distance < best) { best = distance; nearest = item; }
    }
    return nearest;
  }
  function consume(item: typeof food[number], position: T.Vector3) {
    const index = food.indexOf(item);
    if (index < 0) return;
    food.splice(index,1);
    item.mesh.removeFromParent();
    splash(position);
  }
  function updateFood(dt: number) {
    for (let i=food.length-1;i>=0;i--) {
      const item=food[i], p=item.mesh.position;
      item.age+=dt;
      if (item.age > 100) { item.mesh.removeFromParent(); food.splice(i,1); continue; }
      if (item.settled) continue;
      p.x=clamp(p.x+Math.sin(elapsed+item.phase)*dt*.033,-5.8,5.8);
      p.z=clamp(p.z+Math.cos(elapsed*.7+item.phase)*dt*.037,-2.8,2.8);
      p.y-=dt*(item.type==="pellets" ? 1.10 : .12);
      if (p.y<=item.landing+.035) {
        if (item.type === "flakes") { food.splice(i,1); item.mesh.removeFromParent(); }
        else { item.settled=true; p.y=item.landing+.035; }
      }
    }
  }
  function publishHealth() {
    const report: AquariumHealth = {};
    for (const entry of school) if (entry.energy < .39) report[entry.kind]=(report[entry.kind] ?? 0)+1;
    for (const object of placed.values()) if (isShrimp(object.item.kind) && object.energy < .39)
      report[object.item.kind]=(report[object.item.kind] ?? 0)+1;
    const fingerprint = JSON.stringify(report);
    if (fingerprint !== lastHealth) { lastHealth = fingerprint; healthReport?.(report); }
  }
  const viewDirection = new T.Vector3();
  const glassBox = new T.Box3(new T.Vector3(-span / 2, 0, -depth / 2), new T.Vector3(span / 2, 4.5, depth / 2));
  const sightline = new T.Ray();
  const glassEdge = new T.Vector3();

  function cameraPosition() {
    viewDirection.set(Math.sin(angle) * Math.cos(elevation), Math.sin(elevation), Math.cos(angle) * Math.cos(elevation));
    sightline.set(center, viewDirection);
    const surface = sightline.intersectBox(glassBox, glassEdge);
    const closest = surface ? center.distanceTo(surface) + .15 : .15;
    const frameDistance = camera.aspect < 1 ? 15 + (1 - camera.aspect) * 10 : 14.8;
    const requested = frameDistance / zoom;
    const distance = Math.max(closest, requested);
    camera.position.copy(center).addScaledVector(viewDirection, distance);
    const opticalZoom = distance / requested;
    if (camera.zoom !== opticalZoom) {
      camera.zoom = opticalZoom;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(center);
    camera.updateMatrixWorld();
  }

  const desiredRotation = new T.Quaternion();
  const desiredAngles = new T.Euler(0, 0, 0, "YXZ");
  let nextWaterUpdate = 0;

  function paint(dt = 0) {
    cameraPosition();
    if (dt > 0 && food.length) updateFood(dt);
    waterTime.value = elapsed;
    for (let i = spawnRings.length - 1; i >= 0; i--) {
      const ring = spawnRings[i], progress = (elapsed - ring.start) / .8;
      if (progress >= 1) {
        ring.mesh.removeFromParent(); ring.pearls.removeFromParent(); ring.mesh.material.dispose(); spawnRings.splice(i, 1);
      } else {
        ring.mesh.scale.setScalar(.13 + progress * .62);
        ring.mesh.material.opacity = .64 * (1-progress);
        ring.pearls.scale.setScalar(.14 + progress);
        ring.pearls.position.y = ring.mesh.position.y + progress * .42;
      }
    }
    if (Math.floor(elapsed * 7) !== Math.floor((elapsed - dt) * 7)) renderer.shadowMap.needsUpdate = true;
    if (dt > 0) {
      const steps = Math.ceil(dt / (1 / 50));
      for (let i = 0; i < steps; i++) swimStep(swimmers, obstacles, elapsed - dt + i * dt / steps, dt / steps);
    }
    for (const entry of school) {
      const { model, asset, motion } = entry;
      const { position, forward, velocity, phase, effort, seed, gold } = motion;
      if (dt > 0 && heldFish !== entry) {
        entry.energy = Math.max(0,entry.energy-dt*.0085);
        const meal = nearestFood(position,"flakes",3.1);
        if (meal) {
          feedDirection.subVectors(meal.mesh.position,position);
          if (feedDirection.lengthSq() < .085) {
            consume(meal,position);
            entry.energy = Math.min(1,entry.energy+.41);
          } else velocity.lerp(feedDirection.normalize().multiplyScalar(.94),1-Math.exp(-dt*1.7));
        }
      }
      model.position.copy(position);
      model.position.y += Math.sin(elapsed * 2.1 + seed * 1.93) * .015 * (1 - clamp(velocity.length() / .60, 0, 1));
      const speed = velocity.length();
      const horizontal = Math.hypot(forward.x, forward.z);
      const bank = motion.bank ?? 0;
      const pitch = clamp(Math.atan2(forward.y, horizontal), -.42, .42);
      desiredRotation.setFromEuler(desiredAngles.set(bank, Math.atan2(-forward.z, forward.x), pitch));
      if (dt > 0) {
        const gap = model.quaternion.angleTo(desiredRotation);
        model.quaternion.slerp(desiredRotation, Math.min(1 - Math.exp(-dt * 5), dt * 2.0 / Math.max(.001, gap)));
      }

      // The GLB's sine/cosine morph bases encode a phase delay along the body:
      // combining them evaluates a traveling lateral wave with a nearly still head.
      const power = gold ? .12 + .85 * effort * Math.min(1, speed / .6)
        : .19 + .78 * effort * Math.min(1, speed / .73);
      const flutter = (.33 + .52 * (1 - Math.min(1, speed))) * (.5 + .5 * Math.sin(elapsed * 11.5 + seed));
      const breath = (.40 + .31 * Math.min(1, speed)) * (.5 + .5 * Math.sin(elapsed * (gold ? 5.7 : 7.8) + seed)) ** 1.45;
      asset?.pose(dt, phase, power, flutter, breath, speed);
    }
    if (dt > 0) {
      shrimpWalkSurfaces.length = 0;
      shrimpWalkSurfaces.push(floorMesh, ...fixedRockMeshes, ...plantSurfaces, ...broadPlantSurfaces);
      for (const entry of placed.values()) {
        if (entry.root.visible && !isShrimp(entry.item.kind) && entry.item.kind !== "snail") shrimpWalkSurfaces.push(entry.root);
      }
    }
    if (dt > 0) for (const object of placed.values()) {
      const { item, root } = object;
      const shrimp = isShrimp(item.kind);
      if (item.id === movingScapeId || (!shrimp && item.kind !== "snail")) continue;
      if (!shrimp) {
        const phase = elapsed * .22 + item.position[0] * 2.6;
        root.position.x = clamp(item.position[0] + (Math.cos(phase) - 1) * .18, -5.7, 5.7);
        root.position.z = clamp(item.position[2] + Math.sin(phase) * .18, -2.72, 2.72);
        if (elapsed >= object.nextSurface) {
          object.contact = surfaceBelow(root.position.x, root.position.z, root.position.y + .58).y;
          object.nextSurface = elapsed + .135;
        }
        root.position.y = T.MathUtils.damp(root.position.y, (object.contact ?? item.position[1]) + .012, 12, dt);
        object.shrimpPose?.(elapsed, .22, false, false);
        continue;
      }

      object.energy = Math.max(0, object.energy - dt * .009);
      let state = shrimpStates.get(root);
      if (!state) {
        state = {
          mode: "GRAZING", cycle: Math.random() * 22, escapeUntil: 0, nextEscape: elapsed + 1,
          heading: new T.Vector3(1, 0, 0).applyQuaternion(root.quaternion),
          walking: true, nextStep: elapsed + .4 + Math.random() * .8,
          traveled: 0, nextCrumb: elapsed, turn: Math.random() * Math.PI * 2,
          normal: new T.Vector3().fromArray(item.normal).normalize(), contact: root.position.clone(),
        };
        shrimpStates.set(root, state);
      }
      const meal = nearestFood(root.position, "pellets", 1.5)
        ?? (item.kind === "fanShrimp" ? nearestFood(root.position, "flakes", 1.5) : undefined);
      const length = object.size.x * item.scale;
      shrimpMouth.copy(root.position).addScaledVector(state.heading, length * .20);
      const eating = Boolean(meal && shrimpMouth.distanceToSquared(meal.mesh.position) <= .05 ** 2);
      if (elapsed >= state.nextStep) {
        state.walking = !state.walking;
        state.nextStep = elapsed + (state.walking ? .4 + Math.random() * .8 : .5 + Math.random() * 1.5);
        if (state.walking) state.turn += T.MathUtils.degToRad((Math.random() * 2 - 1) * 35);
      }
      const nearCursor = elapsed - cursorMovedAt < .16 && cursorRay.distanceSqToPoint(root.position) < .15 ** 2;
      const nearLargeFish = school.some(fish => fishSpecies[fish.kind].lengthCm >= 5
        && fish.motion.position.distanceToSquared(root.position) < .30 ** 2);
      if ((nearCursor || nearLargeFish) && elapsed >= state.nextEscape) {
        state.escapeUntil = elapsed + .55;
        state.nextEscape = elapsed + 12;
      }
      state.cycle = (state.cycle + dt) % 20;
      const deliberateFlick = state.cycle >= 19.65;
      const mode: ShrimpMotion = deliberateFlick || elapsed < state.escapeUntil ? "ESCAPE_FLICK"
        : meal?.type === "flakes" ? "DART_SWIM" : meal ? "FORAGING"
        : state.cycle >= 14 ? "DART_SWIM" : "GRAZING";
      if (mode !== state.mode && (mode === "GRAZING" || mode === "FORAGING")) object.nextSurface = 0;
      state.mode = mode;
      const swimming = mode === "DART_SWIM" || mode === "ESCAPE_FLICK";
      const escaping = mode === "ESCAPE_FLICK";
      const picking = !escaping && (eating || !swimming && !state.walking);
      const heading = feedDirection;
      const wander = state.turn;
      heading.set(Math.cos(wander), Math.sin(wander * .63) * .58, Math.sin(wander));
      if (meal) heading.subVectors(meal.mesh.position, root.position);
      if (!swimming) heading.addScaledVector(state.normal, -heading.dot(state.normal));
      else if (!escaping && !meal) heading.y = state.cycle < 16.3 ? .42 : -.65;
      if ((!picking || eating) && !escaping && heading.lengthSq() > .00001) {
        state.heading.lerp(heading.normalize(), 1 - Math.exp(-dt * 4)).normalize();
      }
      if (!swimming) {
        state.heading.addScaledVector(state.normal, -state.heading.dot(state.normal));
        if (state.heading.lengthSq() < .00001) state.heading.crossVectors(state.normal, shrimpOffset.set(0, 0, 1));
        state.heading.normalize();
      }
      const gaitWindow = Math.min(1, Math.max(0, (state.nextStep - elapsed) / .18));
      const pace = 1 + .20 * Math.sin(item.position[0] * 13 + item.position[2] * 19 + state.turn);
      const speed = (escaping ? .83 : picking ? 0 : swimming ? .30 : (meal ? .095 : .072) * gaitWindow) * pace;
      shrimpPrevious.copy(root.position);
      root.position.addScaledVector(state.heading, dt * speed * (escaping ? -1 : 1));
      if (escaping) root.position.y += dt * .18;
      root.position.x = clamp(root.position.x, waterBounds.min.x, waterBounds.max.x);
      root.position.z = clamp(root.position.z, waterBounds.min.z, waterBounds.max.z);
      root.position.y = Math.min(root.position.y, waterBounds.max.y);
      const ground = substrateHeight(root.position.x, root.position.z);
      if (!swimming && elapsed >= object.nextSurface) {
        object.nextSurface = elapsed + .095;
        // Look ahead for steep faces, then probe back toward the current surface.
        const anchor = shrimpTangent.copy(root.position).addScaledVector(state.normal, Math.max(.012, length * .10));
        shrimpProbe.set(anchor, state.heading);
        shrimpProbe.far = Math.max(.035, length * .24);
        const faceAhead = speed > 0 ? shrimpProbe.intersectObjects(shrimpWalkSurfaces, true)[0] : undefined;
        shrimpProbe.set(anchor, shrimpOffset.copy(state.normal).negate());
        shrimpProbe.far = Math.max(.09, length * .50);
        const hit = faceAhead ?? shrimpProbe.intersectObjects(shrimpWalkSurfaces, true)[0];
        if (hit?.face) {
          state.contact.copy(hit.point);
          shrimpInstanceFrame.copy(hit.object.matrixWorld);
          if (hit.object instanceof T.InstancedMesh && hit.instanceId !== undefined) {
            hit.object.getMatrixAt(hit.instanceId, shrimpBasis);
            shrimpInstanceFrame.multiply(shrimpBasis);
          }
          state.normal.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(shrimpInstanceFrame)).normalize();
          const incoming = faceAhead ? state.heading : shrimpProbe.ray.direction;
          if (state.normal.dot(incoming) > 0) state.normal.negate();
        } else {
          const landing = surfaceBelow(root.position.x, root.position.z, root.position.y + .16, true);
          state.contact.set(root.position.x, landing.y, root.position.z);
          state.normal.copy(landing.normal);
        }
      }
      if (!swimming) {
        const gap = shrimpOffset.subVectors(state.contact, root.position).dot(state.normal);
        root.position.addScaledVector(state.normal, clamp(gap + .02 * length, -.35 * dt, .35 * dt));
      }
      root.position.y = Math.max(root.position.y, ground + .02 * length);
      const localUp = swimming ? up : state.normal;
      shrimpTangent.copy(state.heading).addScaledVector(localUp, -state.heading.dot(localUp));
      if (shrimpTangent.lengthSq() > .00001) {
        shrimpTangent.normalize();
        shrimpSide.crossVectors(shrimpTangent, localUp).normalize();
        desiredRotation.setFromRotationMatrix(shrimpBasis.makeBasis(shrimpTangent, localUp, shrimpSide));
        if (picking && !swimming) desiredRotation.multiply(rotationAxis.setFromAxisAngle(shrimpOffset.set(0, 0, 1), -Math.PI / 15));
        root.quaternion.slerp(desiredRotation, 1 - Math.exp(-dt * 4));
      }
      let strideRate = 0;
      if (!swimming && speed > 0) {
        shrimpOffset.subVectors(root.position, shrimpPrevious);
        shrimpOffset.addScaledVector(state.normal, -shrimpOffset.dot(state.normal));
        const strides = shrimpOffset.length() / Math.max(.06, length);
        strideRate = strides / dt;
        state.traveled += strides;
      }
      object.shrimpPose?.(elapsed, swimming ? 1 : strideRate, picking, swimming, escaping, state.traveled);
      if (meal && eating && !escaping) {
        const bite = Math.min(meal.remaining, dt * .40);
        meal.remaining -= bite;
        const size = Math.cbrt(meal.remaining);
        meal.mesh.scale.set(size, meal.type === "flakes" ? size * .24 : size, size);
        object.energy = Math.min(1, object.energy + bite * .65);
        if (elapsed >= state.nextCrumb) {
          splash(meal.mesh.position, true);
          state.nextCrumb = elapsed + .39;
        }
        if (meal.remaining <= .001) {
          const index = food.indexOf(meal);
          if (index !== -1) food.splice(index, 1);
          meal.mesh.removeFromParent();
        }
      }
    }
    if (highlightedFish || selectedScape) syncHighlight();
    if (elapsed >= nextHealth) { nextHealth=elapsed+.6; publishHealth(); }
    for (const { root } of plantModels.values()) root.rotation.z = Math.sin(elapsed * .85 + root.position.x) * .032;
    for (let i = 0; i < 72; i++) {
      const progress = (i * .133 + elapsed * (.065 + i % 4 * .013)) % 1;
      bubbleBuffer.setXYZ(i, (i % 3 - 1) * 3.7 + Math.sin(i + progress * 9) * .3, .03 + progress * 4.42, Math.sin(i * 5.3) * 2.5);
    }
    bubbleBuffer.needsUpdate = true;
    if (elapsed >= nextWaterUpdate) {
      nextWaterUpdate = elapsed + .05;
      for (const [i, mote] of specks.entries()) {
        const sway = elapsed * .28 + mote.phase;
        suspendedBuffer.setXYZ(i, mote.x + Math.sin(sway) * .27,
          mote.y + Math.sin(sway * .66) * .12, mote.z + Math.cos(sway * .82) * .22);
      }
      suspendedBuffer.needsUpdate = true;
      const wave = geometry.water.attributes.position;
      for (let i = 0; i < wave.count; i++) {
        wave.setZ(i, Math.sin(wave.getX(i) * 1.9 + wave.getY(i) + elapsed * 2.5) * .036 +
          Math.cos(wave.getY(i) * 2.5 - elapsed * 1.3) * .022);
      }
      wave.needsUpdate = true;
      geometry.water.computeVertexNormals();
    }
    renderer.render(scene, camera);
  }
  function sizeDrawingBuffer() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const preset = aquariumQuality[qualityLevel];
    const ratio = Math.min(preset.ratio * Math.min(devicePixelRatio, 1.25), preset.ratio + .25,
      Math.sqrt(preset.pixels / (width * height)));
    renderer.setDrawingBufferSize(width, height, ratio);
  }

  function applyQuality(level: QualityLevel) {
    if (qualityLevel === level) return;
    qualityLevel = level;
    sizeDrawingBuffer();
  }

  function tick(timestamp: number) {
    const interval = previous ? timestamp - previous : 0;
    const dt = Math.min(interval / 1000, .05);
    elapsed += dt;
    previous = timestamp;
    if (qualityChoice === "auto" && interval > 0) {
      sampledFrames++;
      sampledTime += interval;
      if (sampledTime >= 3000) {
        const fps = sampledFrames * 1000 / sampledTime;
        const index = qualityLevels.indexOf(qualityLevel);
        const next = fps < 28 ? Math.max(0, index - 1) : fps > 55 ? Math.min(2, index + 1) : index;
        applyQuality(qualityLevels[next]);
        sampledFrames = sampledTime = 0;
      }
    }
    paint(dt);
    frame = requestAnimationFrame(tick);
  }
  function reschedule() {
    cancelAnimationFrame(frame);
    previous = sampledFrames = sampledTime = 0;
    if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function pointRay(x: number, y: number) {
    ndc.set(x * 2 - 1, 1 - y * 2);
    ray.setFromCamera(ndc, camera);
  }
  const observer = new ResizeObserver(() => {
    camera.aspect = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
    sizeDrawingBuffer();
    paint();
  });
  setScape(defaultScape);
  void prepareScapeAssets().then(() => {
    if (disposed || !placed.size) return;
    const items = [...placed.values()].map(object => object.item);
    placed.forEach(object => object.dispose());
    placed.clear();
    setPlacedScape(items, selectedScape);
  });
  observer.observe(canvas);
  const contextLost = (event: Event) => { event.preventDefault(); onUnavailable(); };
  canvas.addEventListener("webglcontextlost", contextLost);
  document.addEventListener("visibilitychange", reschedule);
  return {
    setPlacedScape,
    onHealth(callback: ((health: AquariumHealth) => void) | null) {
      healthReport=callback;
      lastHealth="";
      publishHealth();
    },
    feed(type: AquariumFood, position: [number,number,number]) {
      for (let i=0;i<15;i++) {
        if (food.length>=75) food.shift()?.mesh.removeFromParent();
        const mesh=new T.Mesh(foodGeometry,type==="flakes"?flakeMaterial:pelletMaterial);
        const theta=i*2.39996, radius=.12+sample(i+elapsed)*.60;
        mesh.position.set(clamp(position[0]+Math.cos(theta)*radius,-5.75,5.75),4.24-sample(i+41)*.07,
          clamp(position[2]+Math.sin(theta)*radius,-2.75,2.75));
        mesh.rotation.set(theta,theta*.4,theta*.6);
        if (type==="flakes") mesh.scale.set(.86,.21,.74);
        scene.add(mesh);
        food.push({ mesh,type,age:0,settled:false,phase:theta,remaining:1,landing:surfaceBelow(mesh.position.x,mesh.position.z,4.4).y });
      }
      paint();
    },
    disturbShrimp(x: number, y: number) {
      pointRay(x, y);
      cursorRay.copy(ray.ray);
      cursorMovedAt = elapsed;
    },
    fishPoint(x: number, y: number, anchor?: [number, number, number]) {
      if (x < 0 || x > 1 || y < 0 || y > 1) return null;
      pointRay(x,y);
      const volume = ray.ray.intersectBox(waterBounds, new T.Vector3());
      if (!volume) return null;
      const normal = camera.getWorldDirection(new T.Vector3());
      const plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, anchor ? new T.Vector3().fromArray(anchor)
        : new T.Vector3(0, 2.10, 0));
      const point = ray.ray.intersectPlane(plane,new T.Vector3()) ?? volume;
      waterBounds.clampPoint(point,point);
      point.y = Math.max(point.y, substrateHeight(point.x,point.z)+.18);
      return point.toArray();
    },
    previewFish(position: [number, number, number] | null, kind?: FishKind) {
      creatureGhost.visible = Boolean(position);
      if (position) {
        creatureGhost.position.fromArray(position);
        const size = (kind ? fishSpecies[kind].lengthCm : 4) / 4;
        creatureGhost.scale.set(1.6*size,.60*size,.55*size);
      }
      paint();
    },
    queueFish(kind: FishKind, position: [number, number, number]) {
      const queue = queuedFish.get(kind) ?? [];
      queue.push(position);
      queuedFish.set(kind,queue);
    },
    pickFish(x: number, y: number) {
      pointRay(x,y);
      let result: Fish | undefined, nearest = Infinity;
      for (const entry of school) {
        const radius = Math.max(.15, entry.motion.radius);
        if (ray.ray.distanceSqToPoint(entry.motion.position) > radius * radius) continue;
        const distance = ray.ray.origin.distanceToSquared(entry.motion.position);
        if (distance < nearest) { result = entry; nearest = distance; }
      }
      if (!result) return null;
      return { id: result.id, kind: result.kind, position: result.motion.position.toArray() };
    },
    selectFish(id: string | null) { highlightedFish = id; syncHighlight(); paint(); },
    holdFish(id: string | null, position?: [number, number, number]) {
      heldFish = id ? school.find(entry => entry.id === id) : undefined;
      if (heldFish && position) {
        heldFish.motion.position.fromArray(position);
        heldFish.motion.velocity.set(0,0,0);
        heldFish.motion.acceleration.set(0,0,0);
      }
      swimmers = school.filter(entry => entry !== heldFish).map(entry => entry.motion);
      paint();
    },
    removeFish(id: string) {
      for (const entries of fish.values()) {
        const index = entries.findIndex(entry => entry.id === id);
        if (index >= 0) { entries.push(...entries.splice(index,1)); return; }
      }
    },
    fishPositions() {
      return Object.fromEntries([...fish].map(([kind, entries]) => [kind, entries.map(entry => entry.motion.position.toArray())]));
    },
    restoreFishPositions(positions: Partial<Record<FishKind,[number, number, number][]>>) {
      for (const [kind, entries] of fish) entries.forEach((entry,index) => {
        const point = positions[kind]?.[index];
        if (point?.length === 3 && point.every(Number.isFinite)) {
          waterBounds.clampPoint(entry.motion.position.fromArray(point),entry.motion.position);
          const p = entry.motion.position;
          p.y = Math.max(p.y, substrateHeight(p.x,p.z)+.18);
        }
      });
      paint();
    },
    scapePoint,
    duplicateScapePose(x: number, z: number): ScapePose {
      return { position: [x, substrateHeight(x, z), z], normal: [0, 1, 0] };
    },
    previewScape,
    pickScape,
    scapeThumbnails,
    moveScape(id: string, pose: ScapePose) {
      movingScapeId = id;
      const object = placed.get(id);
      if (!object) return;
      const updated = { ...object.item, ...pose };
      if (updated.kind === "mound") updateTerrain(mounds.map(mound => mound.id === id ? updated : mound));
      applyScapePose(object, updated);
      updateObstacles();
      syncHighlight();
      renderer.shadowMap.needsUpdate = true;
      paint();
    },
    setGraphics(choice: QualityChoice, color: AquariumColor) {
      if (qualityChoice !== choice) {
        qualityChoice = choice;
        sampledFrames = sampledTime = 0;
        applyQuality(choice === "auto" ? "medium" : choice);
      }
      vivid.value = color === "vivid" ? 1 : 0;
      paint();
    },
    setPaused(value: boolean) { paused = value; reschedule(); },
    setZoom(value: number) {
      zoom = value;
      if (zoom === 1) center.set(0, 1.8, 0);
      paint();
    },
    zoomAt(x: number, y: number, factor: number, maximum: number) {
      const next = clamp(zoom * factor, 1, maximum);
      if (next === zoom) return zoom;
      if (next > zoom) {
        pointRay(x, y);
        const floor = ray.intersectObject(floorMesh)[0];
        const point = floor?.point ?? ray.ray.intersectBox(glassBox, new T.Vector3());
        if (point) {
          point.x = clamp(point.x, -span / 2 + .08, span / 2 - .08);
          point.z = clamp(point.z, -depth / 2 + .08, depth / 2 - .08);
          point.y = clamp(point.y, Math.max(.08, substrateHeight(point.x, point.z) + .06), 4.42);
          center.lerp(point, 1 - zoom / next);
        }
      }
      zoom = next;
      if (zoom === 1) center.set(0, 1.8, 0);
      paint();
      return zoom;
    },
    focusPlant(id: string) {
      const plant = plantModels.get(id);
      if (!plant) return;
      center.set(plant.root.position.x, .78, plant.root.position.z);
      paint();
    },
    orbit(dx: number, dy: number) { angle -= dx * 5; elevation = clamp(elevation + dy * 3.8, .07, 1.52); paint(); },
    setAngle(preset: TankAngle) {
      center.set(0, 1.8, 0);
      angle = { front: 0, side: Math.PI / 2, back: Math.PI, top: 0 }[preset];
      elevation = preset === "top" ? 1.48 : .28;
      paint();
    },
    pick(x: number, y: number) {
      pointRay(x, y);
      const hits = ray.intersectObjects([...plantModels.values()].map(model => model.root), true);
      for (const hit of hits) {
        if (hit.object instanceof T.Mesh && hit.object.material === materials.shadow) continue;
        let root = hit.object.parent;
        while (root && root !== scene) {
          if (typeof root.userData.plantId === "string") return root.userData.plantId as string;
          root = root.parent;
        }
      }
      return null;
    },
    groundAt(x: number, y: number) {
      pointRay(x, y);
      if (!ray.ray.intersectPlane(ground, intersection)) return null;
      return { x: intersection.x / span + .5, depth: intersection.z / depth + .5 };
    },
    setPlants(plants: AquariumPlant[], active: string | null) {
      const keep = new Set(plants.map(plant => plant.id));
      for (const [id, { root, contact }] of plantModels) if (!keep.has(id)) {
        root.removeFromParent();
        contact?.removeFromParent();
        contact?.geometry.dispose();
        plantModels.delete(id);
      }
      for (const plant of plants) {
        let model = plantModels.get(plant.id);
        if (model?.kind !== plant.kind) {
          model?.root.removeFromParent();
          model?.contact?.removeFromParent();
          model?.contact?.geometry.dispose();
          model = { kind: plant.kind, root: makePlant(plant.kind) };
          model.root.userData.plantId = plant.id;
          plantModels.set(plant.id, model);
          scene.add(model.root);
        }
        const x = (plant.x - .5) * span;
        const z = (plant.depth - .5) * depth;
        if (!model.contact || x !== model.root.position.x || z !== model.root.position.z) {
          model.contact?.removeFromParent();
          model.contact?.geometry.dispose();
          model.contact = contactShadow(x, z, .64, .49);
        }
        model.root.position.set(x, substrateHeight(x, z), z);
      }
      const selected = active ? plantModels.get(active) : undefined;
      selection.visible = Boolean(selected);
      if (selected) selection.position.copy(selected.root.position).y += .023;
      updateObstacles();
      paint();
    },
    setFish(counts: FishCounts) {
      fishKinds.forEach((kind, school) => {
        const group = fish.get(kind) ?? [];
        while (group.length > counts[kind]) {
          const entry = group.pop()!;
          entry.model.removeFromParent();
          entry.asset?.dispose();
        }
        while (group.length < counts[kind]) {
          const entry = makeFish(kind, group.length, school);
          const position = queuedFish.get(kind)?.shift();
          if (position) {
            entry.motion.position.fromArray(position);
            splash(entry.motion.position);
          }
          group.push(entry);
        }
        fish.set(kind, group);
      });
      school = [...fish.values()].flat();
      swimmers = school.map(entry => entry.motion);
      paint();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", reschedule);
      canvas.removeEventListener("webglcontextlost", contextLost);
      gravel.dispose();
      litter.dispose();
      litter.material.dispose();
      disposeAquascape();
      ghost?.dispose();
      for (const object of placed.values()) object.dispose();
      highlight.dispose();
      suspended.dispose();
      suspendedMaterial.dispose();
      bubbleTexture.dispose();
      for (const item of hardscapeGeometries) item.dispose();
      for (const { contact } of plantModels.values()) contact?.geometry.dispose();
      for (const item of Object.values(geometry)) item.dispose();
      for (const item of Object.values(materials)) item.dispose();
      for (const map of Object.values(surfaces)) map.dispose();
      for (const list of Object.values(leafMaterials)) for (const item of list) item.dispose();
      for (const entry of school) entry.asset?.dispose();
      fishModels.dispose();
      light.shadow.dispose();
      disposeRoom();
      bubbles.dispose();
      spawnRings.forEach(ring => ring.mesh.material.dispose());
      spawnRingGeometry.dispose();
      splashPoints.dispose();
      foodGeometry.dispose();
      pelletMaterial.dispose();
      flakeMaterial.dispose();
      creatureGhost.geometry.dispose();
      creatureGhost.material.dispose();
      bubbleMaterial.dispose();
      renderer.dispose();
    },
  };
}
