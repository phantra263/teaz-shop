import * as T from "three";

export const shrimpColors = {
  shrimp: ["#b42b22", "#e77551", .50],
  amano: ["#999787", "#66584a", .64],
  blueShrimp: ["#183f77", "#3a78ac", .51],
  beeShrimp: ["#ab2024", "#ebd7c2", .48],
  fanShrimp: ["#825632", "#c28b56", .88],
} as const;

export type ShrimpKind = keyof typeof shrimpColors;
export function isShrimp(value: string): value is ShrimpKind {
  return Object.hasOwn(shrimpColors, value);
}

export function createShrimp(kind: ShrimpKind, root: T.Group) {
  const [base, accent, length] = shrimpColors[kind];
  const shell = new T.MeshPhysicalMaterial({
    color: base, transmission: kind === "amano" ? .48 : .35, roughness: .2,
    clearcoat: .8, thickness: .045, ior: 1.34,
  });
  const bands = shell.clone();
  bands.color.set(accent);
  const joints = shell.clone();
  joints.color.lerp(new T.Color("#c0a98f"), .25);
  joints.transmission = .17;
  const pupil = new T.MeshPhysicalMaterial({ color: "#121012", clearcoat: .8, roughness: .19 });
  const sphere = new T.SphereGeometry(1, 20, 12);
  const links = new T.CylinderGeometry(.004, .007, 1, 7);
  const meshes: T.BufferGeometry[] = [sphere, links];
  const legs: T.Object3D[] = [], feelers: T.Object3D[] = [], swimmers: T.Object3D[] = [];
  const carapace = new T.Group();
  root.add(carapace);
  carapace.scale.setScalar(length / .60);
  const oval = (parent: T.Object3D, material: T.Material, position: number[], scale: number[]) => {
    const mesh = new T.Mesh(sphere,material);
    mesh.position.fromArray(position);
    mesh.scale.fromArray(scale);
    parent.add(mesh);
    return mesh;
  };
  const segment = (parent: T.Object3D, from: T.Vector3, to: T.Vector3) => {
    const mesh = new T.Mesh(links, joints);
    mesh.position.copy(from).lerp(to,.5);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),to.clone().sub(from).normalize());
    mesh.scale.y = from.distanceTo(to);
    parent.add(mesh);
  };
  oval(carapace,shell,[.12,.143,0],[.13,.073,.064]);
  oval(carapace,bands,[.219,.151,0],[.056,.028,.034]);
  for (let i=0;i<6;i++) {
    const x=.026-i*.052, y=.143-i*i*.0027;
    const ring = oval(carapace,kind === "beeShrimp" && i%2 ? bands : shell,
      [x,y,0],[.075-i*.007,.068-i*.007,.061-i*.007]);
    ring.rotation.z=i*.11;
    if (kind === "amano" || kind === "fanShrimp") for (const side of [-1,1]) {
      oval(carapace,bands,[x+.013,y-.014,side*(.057-i*.007)],[.012,.004,.003]);
    }
  }
  for (const side of [-1,1]) {
    oval(carapace,bands,[-.258,.065,side*.036],[.078,.016,.043]).rotation.y=side*.43;
    oval(carapace,joints,[.214,.158,side*.057],[.024,.012,.017]);
    oval(carapace,pupil,[.23,.166,side*.070],[.014,.014,.014]);
    for (let i=0;i<5;i++) {
      const leg = new T.Group();
      leg.position.set(.18-i*.052,.096,side*.046);
      carapace.add(leg);
      const knee = new T.Vector3(.022-i*.008,-.026,side*.025);
      const foot = new T.Vector3(.045-i*.016,-.096,side*.043);
      segment(leg,new T.Vector3(),knee);
      segment(leg,knee,foot);
      if (i === 0 && kind === "fanShrimp") oval(leg,bands,[.055,-.091,side*.047],[.028,.008,.032]);
      legs.push(leg);
      const sw = new T.Group();
      sw.position.set(-.04-i*.045,.118-i*.012,side*.035);
      carapace.add(sw);
      oval(sw,joints,[-.014,-.022,side*.013],[.025,.011,.013]).rotation.z=.6;
      swimmers.push(sw);
    }
    for (let pair=0;pair<2;pair++) {
      const pivot = new T.Group();
      pivot.position.set(.211,.142,side*.031);
      const curve = new T.CubicBezierCurve3(new T.Vector3(),new T.Vector3(.12,.11,side*.04),
        new T.Vector3(.28,.06,side*.13),new T.Vector3(.36-pair*.1,-.025,side*.20));
      const geometry = new T.TubeGeometry(curve,24,.0032-pair*.0006,5,false);
      meshes.push(geometry);
      pivot.add(new T.Mesh(geometry,joints));
      carapace.add(pivot);
      feelers.push(pivot);
    }
  }
  return {
    pose(time: number, gait: number, grazing: boolean, dart: boolean) {
      legs.forEach((leg,i) => {
        leg.rotation.y = Math.sin(time*(grazing && i%5===0 ? 23 : 11) + i*1.8)*(.09+gait*.39);
        leg.rotation.z = Math.cos(time*12 + i*1.8)*gait*.23;
      });
      feelers.forEach((pivot,i) => { pivot.rotation.y = Math.sin(time*2.3+i*.88)*.27; });
      swimmers.forEach((leg,i) => { leg.rotation.z = Math.sin(time*(dart ? 31 : 13)+i*.8)*(dart ? .67 : .13); });
      carapace.rotation.z = dart ? .19*Math.sin(time*14) : 0;
    },
    dispose() { meshes.forEach(item=>item.dispose()); [shell,bands,joints,pupil].forEach(item=>item.dispose()); },
  };
}
