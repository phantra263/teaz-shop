import type { ScapeSettings } from "./aquariumScape";
import * as T from "three";

type Flora = "pearl" | "hairgrass" | "anubias" | "java" | "crypt" | "rotala" | "alternanthera" | "ribbon" | "moss" | "hygrophila";
type Patch = { positions: number[]; uv: number[]; colors: number[]; anchors: number[]; flex: number[]; indices: number[] };
type Anchor = { x: number; z: number; y: number };
const palette: Record<Flora, [string, string]> = {
  pearl: ["#264d23", "#618633"], hairgrass: ["#1a3318", "#637c32"],
  anubias: ["#1a3318", "#345b2b"], java: ["#203b1c", "#547536"],
  crypt: ["#35231b", "#656138"], rotala: ["#264d23", "#8f3829"],
  alternanthera: ["#3a4023", "#6e2323"], ribbon: ["#284d2d", "#789745"],
  hygrophila: ["#244822", "#709047"],
  moss: ["#355322", "#728e32"],
};
const tau = Math.PI * 2;

export function createAquascape(
  scene: T.Object3D, surfaces: T.Mesh[], rocks: readonly number[][], ground: (x: number, z: number) => number,
  time: { value: number }, leafPhotos: Partial<Record<Flora, T.Texture>>, bubbleMaterial: T.PointsMaterial, settings: ScapeSettings, single?: Flora,
) {
  const root = new T.Group();
  const patches = new Map<Flora, Patch>();
  const pearls: number[] = [], pearlAnchors: number[] = [], pearlFlex: number[] = [];
  let randomState = settings.seed >>> 0;
  function random() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  }
  function patch(kind: Flora) {
    let data = patches.get(kind);
    if (!data) {
      data = { positions: [], uv: [], colors: [], anchors: [], flex: [], indices: [] };
      patches.set(kind, data);
    }
    return data;
  }

  function blade(kind: Flora, base: Anchor, anchor: Anchor, angle: number, rise: number,
    spread: number, width: number, level = .6, bubble = false) {
    const data = patch(kind);
    const offset = data.positions.length / 3;
    const elongated = kind === "ribbon" || kind === "hairgrass" || kind === "java";
    const segments = elongated ? 11 : 7;
    const shade = new T.Color(palette[kind][0]).lerp(new T.Color(palette[kind][1]), level);
    shade.offsetHSL((random() - .5) * .035, 0, 0).multiplyScalar(.88 + random() * .24);
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const phase = random() * tau;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const power = kind === "pearl" ? .56 : kind === "anubias" ? .80 : elongated ? .44 : .88;
      const outline = kind === "hairgrass" ? (1 - t) ** .72
        : Math.max(.015, Math.sin(Math.PI * t) ** power);
      const twist = kind === "ribbon" ? Math.sin(phase + t * 4.2) * 1.08 : Math.sin(t * 2.1 + phase) * .24;
      const waviness = kind === "crypt" || kind === "java" ? .16 * Math.sin(t * 23 + phase) : 0;
      const x = base.x + dx * spread * t ** 1.4;
      const z = base.z + dz * spread * t ** 1.4;
      const y = base.y + rise * t + Math.sin(t * Math.PI) * Math.abs(spread) * .20;
      const flex = Math.max(0, Math.min(1, (y - anchor.y) / 1.8)) + t * Math.min(.25, width * .85);
      for (const side of [-1, 0, 1]) {
        const edge = side * width * outline;
        data.positions.push(x - dz * edge * Math.cos(twist), y + edge * Math.sin(twist)
          + (side === 0 ? width * outline * .16 : width * outline * waviness), z + dx * edge * Math.cos(twist));
        data.uv.push((side + 1) / 2, t);
        const light = (.79 + t * .21) * (side === 0 ? 1.11 : .96);
        data.colors.push(shade.r * light, shade.g * light, shade.b * light);
        data.anchors.push(anchor.x, anchor.z);
        data.flex.push(flex);
      }
      if (bubble && i === Math.round(segments * .63)) {
        pearls.push(x, y + width * outline * .16 + .009, z);
        pearlAnchors.push(anchor.x, anchor.z);
        pearlFlex.push(flex);
      }
      if (i > 0) {
        const a = offset + i * 3 - 3;
        data.indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3,
          a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
      }
    }
  }
  function crown(kind: Flora, base: Anchor, count: number, size: number) {
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996 + random() * .64;
      const scale = size * (.55 + random() * .65);
      const proportions = kind === "anubias" ? [.39, .57, .18] : kind === "java" ? [.74, .36, .086]
        : kind === "crypt" ? [.56, .49, .105] : [.10, .22, .026];
      const height = proportions[0] * scale;
      blade(kind, base, base, angle, height, proportions[1] * scale, proportions[2] * scale,
        .22 + random() * .58);
    }
  }
  function seedGround(x: number, z: number): Anchor { return { x, z, y: ground(x, z) }; }
  function scatter(count: number, spacing: number, pick: () => [number, number], accept: (x: number, z: number) => boolean) {
    const accepted: [number, number][] = [];
    for (let attempt = 0; attempt < count * 28 && accepted.length < count; attempt++) {
      const [x, z] = pick();
      if (Math.abs(x) > 5.73 || Math.abs(z) > 2.79 || !accept(x, z) ||
        accepted.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < spacing ** 2)) continue;
      accepted.push([x, z]);
    }
    return accepted;
  }

  // The sand channel meanders from the front pane between the two rock banks.
  const path = (z: number) => .74 * Math.sin(z * 1.26 - .25) + .18 * z;
  const dryRock = (x: number, z: number) => rocks.every(([rx, rz, size]) => Math.hypot(rx - x, rz - z) > size * .63);
  const carpet = single ? [] : scatter(Math.round(260 * settings.density), .135, () => [(random() - .5) * 11.4, -.62 + random() * 3.41],
    (x, z) => Math.abs(x - path(z)) > .65 + .17 * (z + .62) && dryRock(x, z)
      && Math.sin(x * 2.8 + Math.sin(z * 2.4)) + Math.cos(z * 3.3 - x * .6) > -.84);
  const grassTufts: Anchor[] = [];
  const stems: { base: Anchor; angle: number; height: number; lean: number }[] = [];
  if (single) {
    const base = { x: 0, y: 0, z: 0 };
    if (single === "rotala") {
      for (let shoot = 0; shoot < 6; shoot++) {
        const angle = shoot * 2.39996;
        const start = { x: Math.cos(angle) * .14, y: 0, z: Math.sin(angle) * .14 };
        const height = 1.18 + random() * .65, lean = .16 + random() * .11;
        stems.push({ base: start, angle, height, lean });
        for (let level = 1; level <= 9; level++) {
          const t = level / 9, reach = lean * t ** 1.4;
          const joint = { x: start.x + Math.cos(angle) * reach, z: start.z + Math.sin(angle) * reach, y: height * t };
          for (let i = 0; i < 3; i++) blade(single, joint, start, angle + i * 2.1 + level * .63,
            level === 9 ? .12 : .05, level === 9 ? .055 : .21 - t * .07,
            level === 9 ? .026 : .047, t);
        }
      }
    } else if (single === "hairgrass") {
      for (let i = 0; i < 8; i++) grassTufts.push({ x: Math.cos(i * 2.4) * .15, y: 0, z: Math.sin(i * 2.4) * .15 });
    } else if (single === "ribbon") {
      for (let i = 0; i < 11; i++) blade(single, base, base, i * 2.39996, 1.35 + random() * .81,
        .27 + random() * .45, .053, .6);
    } else if (single === "moss") {
      for (let i = 0; i < 11; i++) {
        const angle = i * 2.39996;
        crown(single, { x: Math.cos(angle) * random() * .20, y: 0, z: Math.sin(angle) * random() * .20 }, 7, .8);
      }
    } else crown(single, base, 10, 1);
  } else {
  for (const [x, z] of carpet) {
    const base = seedGround(x, z);
    const grass = Math.sin(x * 1.9 - z * 2.65) > .30;
    if (grass) { grassTufts.push(base); continue; }
    for (let j = 0; j < 8; j++) {
      const angle = j * 2.39996 + random() * .8;
      const stem = { ...base, x: x + Math.cos(angle) * random() * .07, z: z + Math.sin(angle) * random() * .07 };
      blade("pearl", stem, base, angle, .09 + random() * .17,
        .045 + random() * .11, .026 + random() * .021,
        .50 + random() * .46, j === 2 && random() < .045);
    }
  }

  for (const [rx, rz, size] of [...rocks, [-2.8, -.8, .86], [-1.5, .26, .62]]) {
    for (const [x, z] of scatter(Math.round(2.6 * settings.density), .28, () => {
      const theta = random() * tau;
      const radius = size * (.73 + random() * .43);
      return [rx + Math.cos(theta) * radius, rz + Math.sin(theta) * radius];
    }, (x, z) => z > -2.5 && Math.abs(x - path(z)) > .9 && dryRock(x, z))) {
      crown("crypt", seedGround(x, z), 9, .67 + random() * .56);
    }
  }

  const backSites = scatter(Math.round(48 * settings.density), .15, () => [(random() - .5) * 11.5, -2.78 + random() * 1.52],
    (x, z) => z < -1.2 && dryRock(x, z) && Math.abs(x - path(z)) > .75
      && Math.sin(x * 1.62 + Math.cos(z * 2)) > -.63);
  for (const [x, z] of backSites) {
    const base = seedGround(x, z);
    const height = 1.50 + random();
    const angle = random() * tau;
    const kind = settings.preset === "dutch"
      ? (x < -1.5 ? "rotala" : x < 2.0 ? "hygrophila" : "alternanthera")
      : x < -1.8 ? "hygrophila" : x < -.4 ? "alternanthera" : "rotala";
    if (z < -2.22 && (x < -3.75 || x > 1.1 && x < 2.65)) {
      for (let j = 0; j < 5; j++) blade("ribbon", base, base, angle + j * 1.8, height * (.84 + random() * .34),
        .38 + random() * .37, .042 + random() * .038, .31 + random() * .42);
      continue;
    }
    const lean = .19 + random() * .27;
    stems.push({ base, angle, height, lean });
    const bud = { x: x + Math.cos(angle) * lean, y: base.y + height - .018, z: z + Math.sin(angle) * lean };
    const budCount = 2 + Math.floor(random() * 3);
    for (let j = 0; j < budCount; j++) {
      blade(kind, bud, base, angle + j * tau / budCount, .072 + random() * .05,
        .029 + random() * .026, .019 + random() * .009, .87 + random() * .13);
    }
    for (let level = 1; level <= 10; level++) {
      const t = level / 11;
      const reach = lean * t ** 1.4;
      const joint = { x: x + Math.cos(angle) * reach, z: z + Math.sin(angle) * reach, y: base.y + height * t };
      const leaves = kind === "rotala" ? 3 : 2;
      for (let j = 0; j < leaves; j++) {
        const length = (kind === "rotala" ? .21 : kind === "hygrophila" ? .36 : .28) * (1.24 - t * .58);
        blade(kind, joint, base, angle + level * 1.16 + tau * j / leaves, length * .37,
          length, length * (kind === "rotala" ? .23 : .33), t ** .73, j === 0 && level > 4 && random() < .07);
      }
    }
  }

  const ray = new T.Raycaster();
  const down = new T.Vector3(0, -1, 0);
  const origin = new T.Vector3();
  const normalMatrix = new T.Matrix3();
  for (const surface of surfaces) {
    surface.updateWorldMatrix(true, false);
    const bounds = new T.Box3().setFromObject(surface);
    const wood = surface.material instanceof T.Material && surface.material.name === "Aquascape driftwood";
    normalMatrix.getNormalMatrix(surface.matrixWorld);
    let epiphytes = 0;
    const sites = scatter(wood ? 125 : 75, .105, () => [
      T.MathUtils.lerp(bounds.min.x, bounds.max.x, random()),
      T.MathUtils.lerp(bounds.min.z, bounds.max.z, random()),
    ], () => true);
    for (const [x, z] of sites) {
      ray.set(origin.set(x, bounds.max.y + .2, z), down);
      const hit = ray.intersectObject(surface, false)[0];
      if (!hit?.face || hit.face.normal.clone().applyNormalMatrix(normalMatrix).y <= .3 || hit.point.y < ground(x, z) + .045) continue;
      const base = { x, z, y: hit.point.y - .014 };
      if (epiphytes < (wood ? 6 : 5) && random() < .14) {
        crown(epiphytes % 2 ? "java" : "anubias", base, 7, .64 + random() * .55);
        epiphytes++;
      } else {
        for (let i = 0; i < 6; i++) {
          const angle = random() * tau;
          const length = .055 + random() * .125;
          blade("moss", base, base, angle, .023 + random() * .076, length, .011,
            .22 + random() * .65);
          if (wood && i % 2 === 0) {
            const shoot = { x: x + Math.cos(angle) * length * .65,
              z: z + Math.sin(angle) * length * .65, y: base.y + .05 };
            blade("moss", shoot, base, angle + .95, -.045, length * .66, .008, .65);
          }
        }
      }
    }
  }

  }

  root.name = single ?? "Layered aquascape";
  scene.add(root);
  const materials: T.Material[] = [];
  const geometries: T.BufferGeometry[] = [];
  function setAnchors(geometry: T.BufferGeometry, anchors: number[], flex: number[]) {
    geometry.setAttribute("plantAnchor", new T.Float32BufferAttribute(anchors, 2));
    geometry.setAttribute("plantFlex", new T.Float32BufferAttribute(flex, 1));
  }
  function sway(shader: Parameters<T.Material["onBeforeCompile"]>[0]) {
    shader.uniforms.plantTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 plantAnchor;\nattribute float plantFlex;\nuniform float plantTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float phase = plantTime * .84 + dot(plantAnchor, vec2(.69,1.12));
        transformed.x += (sin(phase) * .108 + sin(phase * 1.7 + .5) * .027) * plantFlex;
        transformed.z += cos(phase * .77) * .072 * plantFlex;`);
  }
  for (const [kind, data] of patches) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(data.uv, 2));
    geometry.setAttribute("color", new T.Float32BufferAttribute(data.colors, 3));
    setAnchors(geometry, data.anchors, data.flex);
    geometry.setIndex(data.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = new T.MeshPhysicalMaterial({ side: T.DoubleSide, roughness: .28, clearcoat: .4, alphaTest: .4,
      clearcoatRoughness: .32, vertexColors: true, map: leafPhotos[kind] ?? null });
    material.onBeforeCompile = shader => {
      sway(shader);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 leafUv;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nleafUv = uv;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 leafUv;")
        .replace("#include <map_fragment>", kind === "anubias" ? "#include <map_fragment>" : `
          #ifdef USE_MAP
            vec3 photoGrain = texture2D(map, vMapUv).rgb;
            float leafGrain = dot(photoGrain,vec3(.2126,.7152,.0722));
            diffuseColor.rgb *= .69 + .65 * smoothstep(.055,.53,leafGrain);
          #endif`)
        .replace("#include <alphatest_fragment>", `
          float leafMargin = .49 - .05 * pow(abs(leafUv.y * 2.0 - 1.0), 3.0)
            + .018 * sin(leafUv.y * 91.0);
          diffuseColor.a *= 1.0-smoothstep(leafMargin-.028,leafMargin,abs(leafUv.x-.5));
          #include <alphatest_fragment>`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float midrib = 1.0 - smoothstep(.009,.048,abs(leafUv.x-.5));
          float veins = 1.0-smoothstep(.035,.19,abs(sin((leafUv.y-abs(leafUv.x-.5)*.42)*86.0)));
          float micro = sin(leafUv.x*481.0 + sin(leafUv.y*291.0)*1.8)*sin(leafUv.y*419.0);
          diffuseColor.rgb *= 1.0 + .21*midrib + .13*veins + .035*micro;`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          vec3 leafDx = dFdx(-vViewPosition), leafDy = dFdy(-vViewPosition);
          vec3 ridgeX = cross(leafDy,normal), ridgeY = cross(normal,leafDx);
          float leafDet = dot(leafDx,ridgeX);
          float ridge = .0007*midrib + .00028*veins;
          normal = normalize(max(abs(leafDet),1e-9)*normal
            - sign(leafDet)*(dFdx(ridge)*ridgeX+dFdy(ridge)*ridgeY));`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        vec3 overhead = normalize((viewMatrix * vec4(0.,1.,0.,0.)).xyz);
        float thinLeaf = .34 + .66 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0,.82,.62) * thinLeaf * (.055 + .17 * max(0.0, -dot(normal,overhead)));`);
    };
    material.customProgramCacheKey = () => kind === "anubias" ? "plant-anubias" : "plant-foliage";
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide,
      map: material.map, alphaTest: .4 });
    depth.onBeforeCompile = shader => {
      sway(shader);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 shadowLeafUv;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nshadowLeafUv = uv;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 shadowLeafUv;")
        .replace("#include <alphatest_fragment>", `
          float margin = .49 - .05 * pow(abs(shadowLeafUv.y * 2.0 - 1.0), 3.0)
            + .018 * sin(shadowLeafUv.y * 91.0);
          diffuseColor.a *= 1.0-smoothstep(margin-.028,margin,abs(shadowLeafUv.x-.5));
          #include <alphatest_fragment>`);
    };
    mesh.customDepthMaterial = depth;
    materials.push(depth);
    root.add(mesh);
    materials.push(material);
    geometries.push(geometry);
  }
  const instances: T.InstancedMesh[] = [];
  const transform = new T.Object3D();
  function batch(geometry: T.BufferGeometry, count: number, color: string, flex: number) {
    const material = new T.MeshPhysicalMaterial({ color, side: T.DoubleSide, roughness: .35, clearcoat: .20 });
    material.customProgramCacheKey = () => "instanced-flora-" + flex;
    material.onBeforeCompile = shader => {
      shader.uniforms.tuftTime = time;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float tuftTime;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          float flow = tuftTime*.84 + dot(instanceMatrix[3].xz,vec2(.69,1.12));
          transformed.x += sin(flow) * max(0.0,position.y) * ${flex.toFixed(3)};
        `);
    };
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.receiveShadow = true;
    root.add(mesh);
    instances.push(mesh);
    materials.push(material);
    geometries.push(geometry);
    return mesh;
  }
  const grass = new T.BufferGeometry();
  const blades: number[] = [], faces: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = i * 2.39996, dx = Math.cos(a), dz = Math.sin(a);
    const height = .09 + random() * .14;
    const base = blades.length / 3;
    for (let j = 0; j <= 7; j++) {
      const t = j / 7;
      const bend = .11 * t * t;
      const edge = .010 * (1 - t) ** .7;
      blades.push(dx * bend - dz * edge, height * t, dz * bend + dx * edge,
        dx * bend + dz * edge, height * t, dz * bend - dx * edge);
      if (j) { const k = base + j * 2; faces.push(k-2,k-1,k,k-1,k+1,k); }
    }
  }
  grass.setAttribute("position", new T.Float32BufferAttribute(blades, 3));
  grass.setIndex(faces);
  grass.computeVertexNormals();
  const grassBatch = batch(grass, grassTufts.length, "#426c2c", .25);
  grassTufts.forEach(({ x, y, z }, i) => {
    transform.position.set(x, y, z);
    transform.rotation.set(0, random() * tau, 0);
    transform.scale.setScalar(.75 + random() * .53);
    transform.updateMatrix();
    grassBatch.setMatrixAt(i, transform.matrix);
    grassBatch.setColorAt(i, new T.Color().setScalar(.75 + random() * .53));
  });
  const stem = new T.CylinderGeometry(.0013, .024, 1, 5, 10).translate(0, .5, 0);
  const stemPositions = stem.getAttribute("position");
  for (let i = 0; i < stemPositions.count; i++) {
    const y = Math.max(0, stemPositions.getY(i));
    stemPositions.setX(i, stemPositions.getX(i) + y ** 1.4);
  }
  stem.computeVertexNormals();
  const stemBatch = batch(stem, stems.length, "#355227", .055);
  stems.forEach(({ base, angle, height, lean }, i) => {
    transform.position.set(base.x, base.y, base.z);
    transform.rotation.set(0, -angle, 0);
    transform.scale.set(lean, height, .4);
    transform.updateMatrix();
    stemBatch.setMatrixAt(i, transform.matrix);
  });
  const pearlGeometry = new T.BufferGeometry();
  pearlGeometry.setAttribute("position", new T.Float32BufferAttribute(pearls, 3));
  setAnchors(pearlGeometry, pearlAnchors, pearlFlex);
  const pearlMaterial = bubbleMaterial.clone();
  pearlMaterial.size = .024;
  pearlMaterial.opacity = .76;
  pearlMaterial.onBeforeCompile = shader => {
    sway(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float plantTime;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.a *= .77 + .23 * sin(plantTime * 1.6 + gl_FragCoord.x * .072 + gl_FragCoord.y * .031);`);
  };
  root.add(new T.Points(pearlGeometry, pearlMaterial));
  materials.push(pearlMaterial);
  geometries.push(pearlGeometry);
  return () => {
    root.removeFromParent();
    instances.forEach(mesh => mesh.dispose());
    materials.forEach(material => material.dispose());
    geometries.forEach(geometry => geometry.dispose());
  };
}
