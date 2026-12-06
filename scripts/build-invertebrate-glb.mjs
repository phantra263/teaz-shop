import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mkdir, writeFile } from 'node:fs/promises';

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(buffer => { this.result = buffer; this.onloadend(); });
  }
};
const output = new URL('../public/models/aquascape/', import.meta.url);
const tau = 2 * Math.PI;
const physical = settings => new T.MeshPhysicalMaterial({ vertexColors: true, ...settings });
const color = hex => new T.Color(hex);

function surface(parent, material, rows, columns, vertex) {
  const positions = [], colors = [], indices = [], uv = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) {
      const [position, tint] = vertex(i / rows, j / columns);
      positions.push(...position);
      uv.push(i / rows, .5 + Math.sin(j / columns * tau) * .5);
      colors.push(tint.r, tint.g, tint.b);
      if (i < rows && j < columns) {
        const a = i * (columns + 1) + j, b = a + columns + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const model = new T.Mesh(geometry, material);
  parent.add(model);
  return model;
}

function oval(parent, material, tint, position, scale, width = 16, height = 10) {
  const geometry = new T.SphereGeometry(1, width, height);
  const rgb = Array.from({ length: geometry.attributes.position.count }, () => tint.toArray()).flat();
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function tapered(parent, material, palette, points, radii, rows = 12, columns = 6) {
  const curve = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)));
  const frames = curve.computeFrenetFrames(rows);
  surface(parent, material, rows, columns, (u, v) => {
    const index = Math.round(u * rows), angle = v * tau;
    const radius = T.MathUtils.lerp(radii[0], radii[1], u);
    const point = curve.getPointAt(u).addScaledVector(frames.normals[index], Math.cos(angle) * radius)
      .addScaledVector(frames.binormals[index], -Math.sin(angle) * radius);
    const joint = Math.pow(Math.max(0, Math.cos(u * 13)), 5) * .53;
    return [point.toArray(), palette[0].clone().lerp(palette[1], joint + .21 * u)];
  });
}

function turnTrack(node, times, angles) {
  const axis = new T.Vector3(0, 1, 0);
  const values = angles.flatMap(angle => new T.Quaternion().setFromAxisAngle(axis, angle).toArray());
  return new T.QuaternionKeyframeTrack(node.name + '.quaternion', times, values);
}

function shrimp(blue) {
  const root = new T.Group();
  const shell = physical({ transmission: .35, roughness: .22, clearcoat: .8, thickness: .045, ior: 1.37 });
  shell.name = "PhotoCarapace";
  const limbs = physical({ transmission: .23, roughness: .25, clearcoat: .63 });
  limbs.name = "PhotoLimbs";
  const eye = physical({ roughness: .14, clearcoat: .85 });
  const base = color(blue ? '#123994' : '#ad2c20'), deep = color(blue ? '#08214d' : '#661e13');
  const light = color(blue ? '#628bc6' : '#eba389');
  const palette = [base, light];
  const tracks = [];
  // One continuous shell with six overlapping relief ridges toward the tail.
  surface(root, shell, 76, 32, (u, v) => {
    const angle = v * tau;
    const x = -.36 + .72 * u;
    const cross = Math.pow(Math.max(.00002, Math.sin(Math.PI * u)), .56) * (.50 + .56 * u);
    const seam = Math.pow(.5 + .5 * Math.cos(u * tau * 10), 14) * (1 - T.MathUtils.smoothstep(u, .52, .60));
    const rough = Math.sin(u * 345 + angle * 13) * Math.sin(angle * 29 - u * 175);
    const radius = cross * (1 + .07 * seam + .012 * rough);
    const y = .12 + .084 * Math.sin(u * Math.PI * .73);
    const tint = base.clone().lerp(light, .17 + .16 * Math.sin(angle) + seam * .19);
    tint.lerp(deep, .26 * Math.max(0, -rough) + .18 * Math.max(0, Math.sin(angle)));
    return [[x, y + Math.sin(angle) * radius * .106, Math.cos(angle) * radius * .082], tint];
  });

  for (const side of [-1, 1]) {
    tapered(root, shell, palette, [[.23,.242,side*.013],[.34,.229,side*.015],[.421,.213,side*.007]], [.016,.0008]);
    tapered(root, limbs, palette, [[.264,.225,side*.044],[.304,.229,side*.066]], [.013,.008], 5);
    oval(root, eye, color('#171228'), [.312,.23,side*.067], [.014,.013,.013], 12, 8);
    for (let i = 0; i < 5; i++) {
      const leg = new T.Group();
      leg.name = 'leg_' + side + '_' + i;
      leg.position.set(.208 - .055 * i,.143,side*.047);
      root.add(leg);
      tapered(leg, limbs, palette, [[0,0,0],[.038,-.029,side*.039],[.01,-.081,side*.070],[.018-.011*i,-.137,side*.076]], [.0055,.00105]);
      const wave = side * .16 * (i % 2 ? -1 : 1);
      tracks.push(turnTrack(leg, [0,.15,.30,.45,.60], [0,wave,0,-wave,0]));
      const x = -.07 - i * .044;
      tapered(root, limbs, palette, [[x,.125,side*.034],[x-.014,.092,side*.049],[x-.045,.074-i*.002,side*.058]], [.008,.0018], 7, 5);
      for (let f = 1; f < 5; f++) {
        tapered(root, limbs, palette, [[x-.011-f*.005,.093-f*.003,side*.049],[x-.042-f*.004,.081-f*.004,side*.065]], [.00195,.00065], 3, 4);
      }
    }
    for (let i = 0; i < 2; i++) {
      const joint = new T.Group();
      joint.name = 'antenna_' + side + '_' + i;
      joint.position.set(.28,.209,side*.036);
      root.add(joint);
      tapered(joint, limbs, palette, [[0,0,0],[.104,.031,side*.042],[.22,.10-i*.145,side*.085],[.40-i*.07,.23-i*.29,side*.155]], [.0027,.00055], 28);
      tracks.push(turnTrack(joint, [0,.30,.60], [.02*side,.14*side,.02*side]));
    }
  }
  const fin = physical({ transmission: .28, roughness: .26, side: T.DoubleSide, clearcoat: .57 });
  fin.name = "PhotoTail";
  for (let leaf = -2; leaf <= 2; leaf++) {
    surface(root, fin, 16, 12, (u,v) => {
      const span = Math.sin(Math.PI * u) ** .7;
      const rib = Math.pow(.5 + .5 * Math.cos(v * tau * 5), 9);
      return [[-.327-u*(.155-Math.abs(leaf)*.014),.147-u*.050 + rib*.003*span,
        u*leaf*.041+(v-.5)*.072*span], base.clone().lerp(light,.19+u*.24+rib*.28)];
    });
  }
  return { root, animations: [new T.AnimationClip('Crawl', .60, tracks)] };
}

function snail() {
  const root = new T.Group();
  const enamel = physical({ roughness: .15, clearcoat: .9, clearcoatRoughness: .16 });
  const skin = physical({ roughness: .63, clearcoat: .33 });
  enamel.name = "PhotoShell";
  const gold = color('#c89032'), charcoal = color('#21170f'), ochre = color('#845832');
  const shell = surface(root, enamel, 68, 56, (u,v) => {
    const a = v * tau, latitude = Math.PI * u;
    const sin = Math.max(.0001, Math.sin(latitude)), cos = Math.cos(latitude);
    const spiral = a * 17 + u * 27 + Math.sin(a * 4 + u * 13) * 1.55 + Math.sin(a * 8 - u * 17) * .49;
    const ridges = Math.sin(a * 37 + u * 26) * Math.sin(u * Math.PI);
    const grit = Math.sin(a * 87 + u * 225) * Math.sin(a * 39 - u * 138);
    const radius = sin * (1 + ridges*.006 + grit*.0017);
    const dark = T.MathUtils.smoothstep(Math.sin(spiral), -.21, .45);
    const tint = gold.clone().lerp(charcoal, dark).lerp(ochre,.13+.09*grit);
    return [[-.075 + Math.cos(a) * radius * .27 + cos*.065,
      .28 + Math.sin(a) * radius * .246 + cos*.03, cos*.200 + Math.sin(a)*radius*.03], tint];
  });
  shell.name = "NeriteShell";
  for (const side of [-1,1]) {
    const coil = [];
    for (let i=0; i<=28; i++) {
      const u=i/28, theta=u*13, r=.012+u*.13;
      coil.push([-.058+r*Math.cos(theta),.303+r*Math.sin(theta),side*(.202-u*u*.034)]);
    }
    tapered(root,enamel,[ochre,gold],coil,[.005,.007],44,6);
  }
  oval(root,enamel,charcoal,[.104,.141,.004],[.153,.091,.155]).rotation.z=.25;
  surface(root, skin, 37, 24, (u,v) => {
    const a = v * tau, r = Math.pow(Math.max(.00001, Math.sin(u*Math.PI)), .63);
    const ripple = Math.sin(u*144 + a*19) * Math.sin(u*89-a*37);
    return [[-.36+u*.80, .051+Math.sin(a)*r*(.045+ripple*.003),
      Math.cos(a)*r*(.125+ripple*.003)], ochre.clone().lerp(gold,.16+ripple*.14)];
  });
  oval(root,skin,ochre,[.263,.086,0],[.125,.066,.082]);
  const tracks=[];
  for (const side of [-1,1]) {
    const pivot = new T.Group();
    pivot.name = 'tentacle_' + side;
    pivot.position.set(.331,.104,side*.043);
    root.add(pivot);
    tapered(pivot,skin,[ochre,gold],[[0,0,0],[.065,.039,side*.043],[.144,.068,side*.073]],[.010,.0013],17);
    oval(root,enamel,charcoal,[.347,.112,side*.052],[.012,.011,.011],12,8);
    tracks.push(turnTrack(pivot, [0,.9,1.8], [0,side*.16,0]));
  }
  return { root, animations: [new T.AnimationClip('Crawl', 1.8, tracks)] };
}

await mkdir(output, { recursive: true });
for (const [name, make] of [['cherry-shrimp', () => shrimp(false)], ['blue-dream-shrimp', () => shrimp(true)], ['amano-shrimp', () => shrimp(false)], ['crystal-red-shrimp', () => shrimp(false)], ['bamboo-shrimp', () => shrimp(false)], ['zebra-nerite', snail]]) {
  const { root, animations } = make();
  root.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(root, true);
  const center = bounds.getCenter(new T.Vector3());
  root.position.set(-center.x,-bounds.min.y,-center.z);
  const axis = new T.Group();
  axis.rotation.y = -Math.PI / 2; // +X modeling axis to the glTF asset's +Z forward.
  axis.add(root);
  let triangles = 0;
  axis.traverse(object => { if (object.isMesh) triangles += object.geometry.index.count / 3; });
  const binary = await new GLTFExporter().parseAsync(axis, { binary: true, animations });
  await writeFile(new URL(name + '.glb', output), Buffer.from(binary));
  console.log(name, triangles, 'triangles');
}
