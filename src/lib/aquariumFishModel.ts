import { loadFishPhoto } from "./aquariumPhotoTextures";
import * as T from "three";
import { fishPigment, fishSpecies } from "./fishSpecies";
import type { FishKind } from "./fishSpecies";
import type { FinStyle } from "./aquariumVarieties";

type Section = [height: number, width: number, center: number];
const spines: Record<string, Section[]> = {
  torpedo: [[0, 0, -.02], [.19, .20, -.04], [.52, .52, -.04], [.91, .89, 0],
    [1, 1, .03], [.86, .86, .02], [.61, .64, -.04], [.31, .34, -.12], [0, 0, -.18]],
  oval: [[0, 0, -.10], [.15, .22, -.08], [.62, .56, -.04], [.92, .90, .02],
    [1, 1, .05], [.91, .92, .03], [.70, .74, -.02], [.37, .45, -.17], [0, 0, -.25]],
  disc: [[0, 0, -.05], [.27, .24, -.06], [.80, .63, 0], [.98, .92, .02],
    [1, 1, 0], [.97, .89, -.02], [.79, .67, -.06], [.46, .43, -.14], [0, 0, -.24]],
  flowing: [[0, 0, -.14], [.20, .25, -.14], [.43, .44, -.10], [.79, .81, -.03],
    [1, 1, .04], [.96, .92, .02], [.74, .72, -.04], [.37, .48, -.11], [0, 0, -.19]],
  bottom: [[0, 0, -.18], [.18, .24, -.17], [.36, .44, -.13], [.64, .69, -.04],
    [.88, .96, .09], [1, 1, .19], [.80, .87, .1], [.42, .62, -.15], [0, 0, -.37]],
};

function spineFor(kind: FishKind) {
  const { group, fins } = fishSpecies[kind];
  if (group === "Cá chuột") return "bottom";
  if (group === "Ông tiên" || group === "Cá đĩa") return "disc";
  if (group === "Phượng hoàng" || group === "Sặc" || group === "Barb" || group === "Cầu vồng" || fins === "skirt") return "oval";
  if (group === "Betta" || group === "Bảy màu" || group === "Molly, mún, kiếm" || kind === "gold") return "flowing";
  return "torpedo";
}

function crossSection(sections: Section[], u: number): Section {
  const station = u * (sections.length - 1);
  const index = Math.min(sections.length - 2, Math.floor(station));
  const t = station - index;
  const a = sections[Math.max(0, index - 1)], b = sections[index];
  const c = sections[index + 1], d = sections[Math.min(sections.length - 1, index + 2)];
  return b.map((start, axis) => {
    const p = a[axis], q = c[axis], r = d[axis];
    return start + .5 * t * (q - p + t * (2 * p - 5 * start + 4 * q - r + t * (3 * start - 3 * q + r - p)));
  }) as Section;
}

const color = new T.Color();
const bright = new T.Color("#dad9c7");
const dorsal = new T.Color("#161b24");

function balanceColor(kind: FishKind, x: number, y: number, shade: number) {
  const pigmentation = fishPigment(kind, x, y);
  color.set(pigmentation);
  const { pattern, stripe } = fishSpecies[kind];
  const marked = !!pattern && pigmentation === stripe;
  if (!marked) color.lerp(y < 0 ? bright : dorsal, Math.min(1, Math.abs(y) ** 2) * (y < 0 ? .43 : .35));
  return color.multiplyScalar(shade);
}

function attachSwimMorphs(geometry: T.BufferGeometry, originX: number, length: number, gills: boolean) {
  const positions = geometry.getAttribute("position");
  const offsets = [0, 1, 2].map(() => new Float32Array(positions.count * 3));
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) + originX;
    const y = positions.getY(i), z = positions.getZ(i);
    const rear = T.MathUtils.clamp((.25 - x / length) / 1.9, 0, 1);
    const amplitude = length * (.018 * rear + .40 * rear ** 2.2);
    const delay = rear * 2.2;
    offsets[0][i * 3 + 2] = amplitude * Math.cos(delay);
    offsets[1][i * 3 + 2] = -amplitude * Math.sin(delay);
    if (gills) {
      const gill = Math.exp(-(((x / length - .48) / .13) ** 2));
      const jaw = Math.exp(-(((x / length - .91) / .10) ** 2));
      offsets[2][i * 3 + 2] = z * .095 * gill;
      offsets[2][i * 3 + 1] = y < 0 ? -length * .013 * jaw : 0;
    }
  }
  geometry.morphAttributes.position = offsets.map(offset => new T.BufferAttribute(offset, 3));
  geometry.morphTargetsRelative = true;
}

function bodyGeometry(kind: FishKind, segments: number) {
  const profile = fishSpecies[kind];
  const [length, height, width] = profile.shape;
  const anatomy = spineFor(kind);
  const sections = spines[anatomy];
  const ringCount = Math.max(20, segments);
  const sides = Math.max(14, Math.round(segments * .55));
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let ring = 0; ring <= ringCount; ring++) {
    const u = ring / ringCount;
    const snout = u > .73 ? .73 + .27 * ((u - .73) / .27) ** 1.72 : u;
    const [h, w, center] = crossSection(sections, snout);
    const anterior = Math.max(0, (u - .84) / .16);
    const spineZ = (u * 2 - 1 - .085 * anterior * anterior) * length;
    for (let side = 0; side < sides; side++) {
      const angle = side * Math.PI * 2 / sides;
      const sin = Math.sin(angle), cos = Math.cos(angle);
      const y = anatomy === "bottom" && sin < 0 ? sin * .56 : sin;
      const lip = Math.exp(-(((u - .96) / .037) ** 2 + ((y + .18) / .15) ** 2));
      const mouth = Math.exp(-(((u - .946) / .063) ** 2 + ((y + .24 + .055 * cos) / .10) ** 2));
      const gill = Math.exp(-(((u - .75 + .026 * y * y) / .019) ** 2)) * Math.abs(cos);
      const flank = width * Math.max(0, w) * cos * (1 - gill * .13);
      // Loft along the spine, then map local +Z forward to TeaZ's +X swim axis.
      vertices.push(spineZ + lip * length * .028, height * (center + h * y), flank);
      const shade = 1 - gill * .25 - lip * .10 - mouth * .42;
      const pigment = balanceColor(kind, 2 * u - 1, y * h, shade);
      colors.push(pigment.r, pigment.g, pigment.b);
      if (ring > 0) {
        const a = (ring - 1) * sides + side;
        const b = (ring - 1) * sides + (side + 1) % sides;
        indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  attachSwimMorphs(geometry, 0, length, true);
  return geometry;
}

type Outline = [number, number][];
const tailOutlines: Record<FinStyle, Outline> = {
  fork: [[-.16,-.13],[-.72,-.72],[-1,-.89],[-.77,-.40],[-.64,0],[-.78,.43],[-1,.91],[-.68,.68],[-.14,.16]],
  long: [[-.18,-.12],[-.72,-.63],[-1.27,-1.03],[-.97,-.47],[-.72,-.04],[-.90,.34],[-1.24,.99],[-.72,.71],[-.13,.17]],
  fan: [[-.10,-.10],[-.52,-.61],[-.90,-.94],[-1.16,-.62],[-1.21,0],[-1.16,.63],[-.88,.94],[-.52,.63],[-.10,.12]],
  sword: [[-.10,-.12],[-1.45,-.86],[-1.01,-.29],[-.86,-.12],[-.85,.22],[-.63,.56],[-.25,.31],[-.12,.13]],
  sail: [[-.14,-.12],[-.52,-.60],[-.87,-.66],[-1.01,-.35],[-1.05,0],[-1.01,.35],[-.81,.71],[-.49,.56],[-.14,.13]],
  angel: [[-.20,-.12],[-.55,-.49],[-.96,-.87],[-.74,-.39],[-.67,0],[-.74,.42],[-.95,.86],[-.52,.46],[-.18,.11]],
  skirt: [[-.16,-.11],[-.72,-.59],[-.93,-.71],[-.68,0],[-.93,.71],[-.69,.54],[-.16,.13]],
};
const dorsalEdge: Outline = [[.02,.02],[-.13,.53],[-.34,1],[-.66,.70],[-.88,.32],[-1,.03]];
const analEdge: Outline = [[.04,0],[-.18,-.62],[-.39,-.92],[-.67,-.73],[-.96,-.14],[-1,0]];
const pectoralEdge: Outline = [[-.05,.06],[-.27,-.06],[-.73,-.36],[-1,-.71],[-.76,-.93],[-.39,-.60]];
const pelvicEdge: Outline = [[-.02,-.01],[-.19,-.29],[-.60,-1],[-.88,-.79],[-1,-.31]];

function finGeometry(outline: Outline, sizeX: number, sizeY: number, anchorX: number, length: number, side = 0) {
  const curve = new T.CatmullRomCurve3(outline.map(([x, y]) => new T.Vector3(x, y, 0)), false, "centripetal");
  const rows = 7, rays = 35;
  const positions: number[] = [0, 0, 0], uv: number[] = [.5, 0], indices: number[] = [];
  for (let row = 1; row <= rows; row++) {
    const span = row / rows;
    for (let ray = 0; ray <= rays; ray++) {
      const u = ray / rays;
      const point = curve.getPoint(u);
      const taper = Math.sin(span * Math.PI);
      positions.push(point.x * sizeX * span, point.y * sizeY * span,
        (side * span * sizeY * (.28 + .29 * Math.sin(u * Math.PI)) + taper * .019 + Math.cos(u * 62) * span * .0018));
      uv.push(u, span);
      if (!ray) continue;
      const current = 1 + (row - 1) * (rays + 1) + ray;
      if (row === 1) indices.push(0, current - 1, current);
      else {
        const prior = current - rays - 1;
        indices.push(prior - 1, current - 1, current, prior - 1, current, prior);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  attachSwimMorphs(geometry, anchorX, length, false);
  return geometry;
}

type PhotoBounds = { minX: number; maxX: number; minY: number; maxY: number };
function applySideUv(geometry: T.BufferGeometry, bounds: PhotoBounds, anchorX = 0, anchorY = 0, forBody = false) {
  const positions = geometry.getAttribute("position");
  const coordinates = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) + anchorX, y = positions.getY(i) + anchorY;
    coordinates[i * 2] = T.MathUtils.clamp((bounds.maxX - x) / (bounds.maxX - bounds.minX), 0, 1);
    coordinates[i * 2 + 1] = T.MathUtils.clamp((y - bounds.minY) / (bounds.maxY - bounds.minY), 0, 1);
  }
  const uv = new T.BufferAttribute(coordinates, 2);
  geometry.setAttribute("fishPhotoUv", uv);
  if (forBody) geometry.setAttribute("uv", uv);
}

export type GeneratedFish = {
  group: T.Group;
  body: T.Mesh;
  fins: T.Mesh[];
  pectorals: T.Mesh[];
  length: number;
};
type FinPart = { geometry: T.BufferGeometry; anchor: [number, number, number]; side: number };
type Style = { parts: FinPart[]; body: T.BufferGeometry; skin: T.MeshPhysicalMaterial; photoBounds: PhotoBounds; photoTask?: Promise<boolean>; fin: T.MeshPhysicalMaterial; iris: T.MeshPhysicalMaterial; eyes: T.Vector3[]; eyeSize: number; whiskers: T.BufferGeometry[] };

export function createFishGenerator(transmission = .13, vivid = { value: 0 }) {
  const styles = new Map<FishKind, Style>();
  let disposed = false;
  const sphere = new T.SphereGeometry(1, 12, 8);
  const pupil = new T.MeshPhysicalMaterial({ color: "#070b11", roughness: .14, clearcoat: 1, clearcoatRoughness: .11 });
  const cornea = new T.MeshPhysicalMaterial({
    color: "#dfebee", roughness: .10, transparent: true, opacity: .21, depthWrite: false,
    clearcoat: 1, clearcoatRoughness: .09, ior: 1.36,
  });
  const barbels = new T.MeshStandardMaterial({ color: "#b7a386", roughness: .66 });
  function createSkin(width: number) {
    const bodyMaterial = new T.MeshPhysicalMaterial({
    vertexColors: true, roughness: .43, metalness: .18, clearcoat: .54, clearcoatRoughness: .29, iridescence: .21,
    iridescenceThicknessMinimum: 130, iridescenceThicknessMaximum: 310,
  });
  bodyMaterial.onBeforeCompile = shader => {
    shader.uniforms.fishVivid = vivid;
    shader.uniforms.photoHalfWidth = { value: width };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 scalePoint;\nattribute vec2 fishPhotoUv;\nvarying vec2 projectedPhoto;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nscalePoint = position;\nprojectedPhoto = fishPhotoUv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 scalePoint;\nuniform float fishVivid;\nuniform float photoHalfWidth;\nvarying vec2 projectedPhoto;")
      .replace("#include <map_fragment>", "")
      .replace("#include <color_fragment>", `#include <color_fragment>
        #ifdef USE_MAP
          vec4 sidePhoto = texture2D(map, projectedPhoto);
          float flankProjection = smoothstep(.05, .43, abs(scalePoint.z) / photoHalfWidth);
          float alignment = smoothstep(.12, .73, sidePhoto.a);
          diffuseColor.rgb = mix(diffuseColor.rgb, sidePhoto.rgb,
            alignment * (.40 + .60 * flankProjection));
        #endif
        vec2 cells = scalePoint.xy * vec2(55., 92.);
        cells.x += mod(floor(cells.y), 2.) * .5;
        vec2 cell = fract(cells) - .5;
        float scaleEdge = 1.0 - smoothstep(.02,.105, abs(length(cell * vec2(.91,1.12)) - .40));
        float flank = smoothstep(.015,.045,abs(scalePoint.z));
        float scaleMask = flank * (1.0 - smoothstep(.19,.29,scalePoint.x));
        diffuseColor.rgb *= 1.0 + scaleMask * (.13 * scaleEdge - .052);
        float luma = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
        diffuseColor.rgb = max(vec3(0.), mix(vec3(luma), diffuseColor.rgb, 1. + fishVivid * .24));
      `)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor *= 1.0 - scaleMask * scaleEdge * .25;
      `)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        #ifndef USE_MAP
          normal = normalize(normal + vec3(cell.x, cell.y, 0.) * scaleEdge * scaleMask * .12);
        #endif
      `)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float chroma = smoothstep(.19,.59, max(diffuseColor.b,diffuseColor.g)-diffuseColor.r);
        float glint = .3 + .7 * abs(dot(normal,normalize(vViewPosition)));
        totalEmissiveRadiance += diffuseColor.rgb * chroma * glint * .30;
      `);
  };

    return bodyMaterial;
  }

  function styleFor(kind: FishKind, segments: number): Style {
    const cached = styles.get(kind);
    if (cached) return cached;
    const profile = fishSpecies[kind];
    const [l, h, w] = profile.shape;
    const { fins, group } = profile;
    const fin = new T.MeshPhysicalMaterial({
      color: profile.fin, transparent: true, opacity: .69, transmission, side: T.DoubleSide,
      roughness: .44, thickness: .035, ior: 1.34, depthWrite: false, forceSinglePass: true,
    });
    fin.onBeforeCompile = shader => {
      shader.uniforms.finPattern = { value: kind === "rummy" ? 1
        : kind === "redSnake" || kind === "yellowSnake" || kind === "dalmatianMolly" || kind === "tigerEndler" ? 2 : 0 };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 finCoords;\nattribute vec2 fishPhotoUv;\nvarying vec2 projectedPhoto;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nfinCoords = uv;\nprojectedPhoto = fishPhotoUv;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 finCoords;\nuniform float finPattern;\nvarying vec2 projectedPhoto;")
        .replace("#include <map_fragment>", "")
        .replace("#include <color_fragment>", `#include <color_fragment>
          float rib = pow(.5 + .5 * cos(finCoords.x * 116. + finCoords.y * 2.6), 8.);
          float edge = smoothstep(.0,.085,finCoords.x) * (1.0-smoothstep(.92,1.,finCoords.x));
          float distal = smoothstep(.44,1.,finCoords.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .38 + vec3(.29,.33,.33), distal * .52);
          diffuseColor.rgb *= .80 + rib * .31;
          float stripe = smoothstep(.19,.80,.5 + .5 * sin(finCoords.x * 31.5 - finCoords.y * 1.8));
          float speckle = smoothstep(.35,.74, sin(finCoords.x * 91. + sin(finCoords.y * 31.)) * sin(finCoords.y * 38.));
          diffuseColor.rgb *= 1. - (finPattern == 1. ? stripe * .81 : finPattern == 2. ? speckle * .74 : 0.) * smoothstep(.12,.71,finCoords.y);
          #ifdef USE_MAP
            vec4 finPhoto = texture2D(map, projectedPhoto);
            float coverage = smoothstep(.10,.65,finPhoto.a);
            diffuseColor.rgb = mix(diffuseColor.rgb, finPhoto.rgb, coverage * .79);
            diffuseColor.a *= .48 + .52 * coverage;
          #endif
          diffuseColor.a *= (.81 + rib * .18) * (1. - distal * .44) * (.38 + edge * .62);
        `);
    };
    const iris = new T.MeshPhysicalMaterial({ color: kind === "rummy" || kind === "black" ? "#c6783a" : "#a49d65",
      metalness: .57, roughness: .30, iridescence: .28, clearcoat: .73 });
    const parts: FinPart[] = [];
    function add(outline: Outline, anchor: [number, number, number], sx: number, sy: number, side = 0) {
      parts.push({ geometry: finGeometry(outline, sx, sy, anchor[0], l, side), anchor, side });
    }
    const flowing = fins === "long" || fins === "fan" || group === "Betta" || kind === "gold";
    const tall = group === "Ông tiên" || group === "Cá đĩa";
    const broad = tall || fins === "sail" || fins === "skirt";
    const apisto = group === "Phượng hoàng";
    const apistoEdge: Outline = [[.02,.03],[-.11,.68],[-.18,1.15],[-.24,.59],[-.33,1.0],[-.42,.54],[-.52,.81],[-.65,.49],[-.84,.25],[-1,.02]];
    const crown: Outline = [[-.19,-.12],[-.89,-.89],[-.66,-.43],[-1.19,-.62],[-.78,-.19],
      [-1.28,-.22],[-.85,.02],[-1.29,.18],[-.83,.22],[-1.22,.55],[-.72,.47],[-.88,.91],[-.17,.14]];
    const veil: Outline = [[-.13,-.12],[-.58,-.64],[-1.06,-1.04],[-1.37,-.86],[-1.28,-.52],
      [-1.36,-.16],[-1.19,.18],[-1.22,.46],[-.88,.79],[-.53,.61],[-.12,.13]];
    const caudal = kind === "crownBetta" ? crown : kind === "betta" ? veil : tailOutlines[fins];
    add(caudal, [-l * .89, -h * .035, 0], l * (flowing ? .81 : .57),
      h * (group === "Betta" ? 2.36 : flowing ? 1.99 : 1.20));
    add(apisto ? apistoEdge : dorsalEdge, [l * .24, h * .76, 0],
      l * (broad || apisto ? 1.02 : .71), h * (group === "Ông tiên" ? 1.49 : broad ? .81 : flowing ? 1.17 : .91));
    add(analEdge, [l * .10, -h * .70, 0], l * (group === "Betta" ? 1.18 : broad ? .94 : .69),
      h * (group === "Ông tiên" ? 1.35 : group === "Betta" ? 1.12 : broad || flowing ? .87 : .62));
    for (const side of [-1, 1]) {
      add(pectoralEdge, [l * .43, -h * .19, side * w * .79], l * .44, h * .56, side);
      add(pelvicEdge, [l * .11, -h * .73, side * w * .38], l * (tall ? .55 : .27), h * (tall ? 1.23 : .44));
    }
    const eyes = [-1, 1].map(side => new T.Vector3(l * .69, h * .19, side * w * .77));
    const whiskers: T.BufferGeometry[] = [];
    if (group === "Cá chuột" || group === "Sặc") for (const side of [-1, 1]) for (const length of [1, .70]) {
      const bottom = group === "Cá chuột";
      const start = new T.Vector3(l * (bottom ? .90 : .46), -h * (bottom ? .30 : .76), side * w * .36);
      const middle = start.clone().add(new T.Vector3(l * (bottom ? .14 : -.10), -h * .43, w * side * .30));
      const tip = middle.clone().add(new T.Vector3(l * (bottom ? .19 : -.27) * length, -h * .44 * length, w * side * .23));
      whiskers.push(new T.TubeGeometry(new T.CatmullRomCurve3([start, middle, tip]), 9, l * .009, 4, false));
    }
    const body = bodyGeometry(kind, segments);
    body.computeBoundingBox();
    const bounds = body.boundingBox!;
    const photoBounds = { minX: bounds.min.x, maxX: bounds.max.x, minY: bounds.min.y, maxY: bounds.max.y };
    for (const { geometry, anchor } of parts) {
      geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      photoBounds.minX = Math.min(photoBounds.minX, box.min.x + anchor[0]);
      photoBounds.minY = Math.min(photoBounds.minY, box.min.y + anchor[1]);
      photoBounds.maxY = Math.max(photoBounds.maxY, box.max.y + anchor[1]);
    }
    applySideUv(body, photoBounds, 0, 0, true);
    for (const { geometry, anchor } of parts) applySideUv(geometry, photoBounds, anchor[0], anchor[1]);
    const style = { body, skin: createSkin(w), photoBounds, parts, iris, fin, eyes,
      eyeSize: Math.min(h * .35, l * .090), whiskers };
    styles.set(kind, style);
    return style;
  }

  return {
    build(kind: FishKind, segments: number): GeneratedFish {
      const style = styleFor(kind, segments);
      const group = new T.Group();
      const body = new T.Mesh(style.body, style.skin);
      group.add(body);
      const fins = style.parts.map(part => {
        const fin = new T.Mesh(part.geometry, style.fin);
        fin.position.set(...part.anchor);
        group.add(fin);
        return fin;
      });
      for (const eye of style.eyes) {
        const side = Math.sign(eye.z), r = style.eyeSize;
        function eyeLayer(material: T.Material, offset: number, diameter: number, depth: number) {
          const layer = new T.Mesh(sphere, material);
          layer.position.copy(eye);
          layer.position.z += side * r * offset;
          layer.scale.set(r * diameter, r * diameter, r * depth);
          group.add(layer);
        }
        eyeLayer(style.iris, 0, 1, .58);
        eyeLayer(pupil, .46, .68, .24);
        eyeLayer(cornea, .28, 1.04, .63);
      }
      for (const whisker of style.whiskers) group.add(new T.Mesh(whisker, barbels));
      const bounds = new T.Box3().setFromObject(group);
      const length = bounds.max.x - bounds.min.x;
      group.position.x = -(bounds.min.x + bounds.max.x) * .5;
      return { group, body, fins, pectorals: fins.filter((_, i) => style.parts[i].side !== 0), length };
    },
    preparePhoto(kind: FishKind, segments: number) {
      const style = styleFor(kind, segments);
      style.photoTask ??= loadFishPhoto(kind).then(photo => {
        if (!photo) return false;
        if (disposed) { photo.map.dispose(); photo.bump?.dispose(); return false; }
        style.skin.map = photo.map;
        style.skin.bumpMap = photo.bump ?? null;
        style.skin.bumpScale = .022;
        style.skin.roughness = .25;
        style.skin.clearcoat = .6;
        style.skin.alphaTest = .10;
        style.skin.transparent = true;
        style.skin.forceSinglePass = true;
        style.skin.needsUpdate = true;
        style.fin.map = photo.map;
        style.fin.needsUpdate = true;
        return true;
      }).catch(() => false);
      return style.photoTask;
    },
    resizeBodies(segments: number, onReplace: (kind: FishKind, geometry: T.BufferGeometry) => void) {
      for (const [kind, style] of styles) {
        const previous = style.body;
        style.body = bodyGeometry(kind, segments);
        applySideUv(style.body, style.photoBounds, 0, 0, true);
        onReplace(kind, style.body);
        previous.dispose();
      }
    },
    dispose() {
      disposed = true;
      for (const material of [pupil, cornea, barbels]) material.dispose();
      sphere.dispose();
      for (const style of styles.values()) {
        style.skin.map?.dispose(); style.skin.bumpMap?.dispose(); style.skin.dispose();
        style.body.dispose(); style.fin.dispose(); style.iris.dispose();
        for (const part of style.parts) part.geometry.dispose();
        for (const whisker of style.whiskers) whisker.dispose();
      }
      styles.clear();
    },
  };
}

export function poseGeneratedFish(fish: GeneratedFish, phase: number, power: number, flutter: number, breath: number) {
  const a = Math.sin(phase) * power;
  const b = Math.cos(phase) * power;
  for (const mesh of [fish.body, ...fish.fins]) {
    const weights = mesh.morphTargetInfluences;
    if (!weights) continue;
    weights[0] = a;
    weights[1] = b;
    weights[2] = mesh === fish.body ? breath : 0;
  }
  fish.pectorals.forEach((fin, i) => {
    const side = i ? 1 : -1;
    fin.rotation.x = side * flutter * .22;
    fin.rotation.y = side * flutter * .17;
  });
}
