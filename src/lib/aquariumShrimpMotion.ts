import { shrimpPattern, shrimpPbr } from "./aquariumShrimpPbr";
import type { ShrimpKind } from "./aquariumShrimp";
import * as T from "three";

export const shrimpLengthCm = { shrimp: 2.2, blueShrimp: 2.2, beeShrimp: 2.2, amano: 4.5, fanShrimp: 6.5 } as const;
export type ShrimpMotion = "GRAZING" | "FORAGING" | "DART_SWIM" | "ESCAPE_FLICK";

export function applyShrimpShaderMotion(root: T.Object3D, owned: Set<T.Material>, variant?: ShrimpKind) {
  root.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(root, true);
  const size = bounds.getSize(new T.Vector3());
  const center = bounds.getCenter(new T.Vector3());
  const phase = Math.random() * Math.PI * 2;
  const uniforms = {
    uTime: { value: 0 }, uWalkSpeed: { value: 0 }, uSwimMode: { value: 0 },
    uAntennaPhase: { value: phase }, uLegPhase: { value: phase }, uPick: { value: 0 },
  };
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return;
    const frame = object.matrixWorld.clone();
    // Convert the tank's +X heading to the shrimp anatomical +Z frame.
    const anatomy = new T.Matrix4().set(
      0, 0, -1 / size.x, center.z / size.x,
      0, 1 / Math.max(.001, size.y), 0, -bounds.min.y / Math.max(.001, size.y),
      1 / size.x, 0, 0, -center.x / size.x,
      0, 0, 0, 1,
    ).multiply(frame);
    const fromAnatomy = new T.Matrix3().setFromMatrix4(anatomy.clone().invert());
    function deform(source: T.Material) {
      const pbr = variant ? shrimpPbr(source, variant) : undefined;
      const material = pbr?.material ?? source.clone();
      owned.add(material);
      material.customProgramCacheKey = () => pbr ? "shrimp-anatomy-pbr-v2" : "shrimp-anatomy-v1";
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms, {
          uShrimpFrame: { value: anatomy }, uShrimpInverse: { value: fromAnatomy },
        });
        if (pbr) {
          Object.assign(shader.uniforms, {
            uShrimpPattern: { value: pbr.pattern }, uShrimpColor: { value: pbr.color }, uShrimpAccent: { value: pbr.accent },
          });
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\nvarying vec3 vShrimpAnatomy; uniform float uShrimpPattern; uniform vec3 uShrimpColor, uShrimpAccent;")
            .replace("#include <color_fragment>", "#include <color_fragment>\n" + shrimpPattern)
            .replace("#include <transmission_fragment>", T.ShaderChunk.transmission_fragment.replace(
              "material.transmission = transmission;",
              "material.transmission = transmission * (1.0 - porcelainBand);",
            ));
        }
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>
            uniform float uTime, uWalkSpeed, uSwimMode, uAntennaPhase, uLegPhase, uPick;
            uniform mat4 uShrimpFrame;
            ${pbr ? "varying vec3 vShrimpAnatomy; uniform float uShrimpPattern;" : ""}
            uniform mat3 uShrimpInverse;`)
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            vec3 anatomy = (uShrimpFrame * vec4(position, 1.0)).xyz;
            ${pbr ? "vShrimpAnatomy = anatomy;" : ""}
            float z = anatomy.z, y = anatomy.y;
            vec3 motion = vec3(0.0);
            float antenna = smoothstep(0.20, 0.49, z) * smoothstep(0.11, 0.36, y);
            float sweep = uTime * 3.5 + z * 8.0 + uAntennaPhase + atan(anatomy.x * 35.0);
            motion.x += antenna * sin(sweep) * mix(.074,.027,uPick);
            motion.y += antenna * sin(2.0 * sweep + 1.0) * .074;
            float feet = (1.0 - smoothstep(.05, .36, y)) * (1.0 - smoothstep(.28, .44, abs(z)));
            float gait = uLegPhase - z * 43.0 + smoothstep(-.022, .022, anatomy.x) * 3.14159;
            motion.z += feet * sin(gait) * (min(1.0,uWalkSpeed * 2.0) * .044 + min(1.0,uSwimMode) * .032);
            motion.y += feet * .16 * max(0.0, cos(gait)) * min(1.0, uWalkSpeed * 2.0 + uSwimMode);
            float claw = feet * smoothstep(.045, .24, z) * (1.0 - smoothstep(.28,.42,z));
            float pick = .5 + .5 * sin(uTime * 18.0 + smoothstep(-.02,.02,anatomy.x) * 3.14159);
            motion.z += claw * uPick * (.045 - pick * .09);
            motion.y += claw * uPick * pick * .17;
            float rear = 1.0 - smoothstep(-.50, .02, z);
            float snap = max(0.0, sin(uTime * 32.0 + uAntennaPhase)) * max(0.0,uSwimMode - .65);
            motion.y -= rear * rear * (.022 * sin(uTime * 4.5 + z * 12.0) + snap * .46);
            motion.z += rear * rear * snap * .15;
            ${pbr ? `
              float frontLeg = smoothstep(.03, .22, z) * (1.0 - smoothstep(.26, .39, z)) * feet;
              motion.x += step(3.5, uShrimpPattern) * anatomy.x * frontLeg * (.58 + .15 * sin(gait));
            ` : ""}
            transformed += uShrimpInverse * motion;`);
      };
      return material;
    }
    object.material = Array.isArray(object.material) ? object.material.map(deform) : deform(object.material);
  });
  let previous = 0;
  return (time: number, stride: number, grazing: boolean, swimming: boolean, escape = false, distance = 0) => {
    const dt = Math.max(0, Math.min(.05, time - previous));
    uniforms.uTime.value = time;
    uniforms.uWalkSpeed.value = stride;
    uniforms.uSwimMode.value = T.MathUtils.damp(uniforms.uSwimMode.value, escape ? 1.8 : swimming ? .82 : 0, 18, dt);
    uniforms.uPick.value = T.MathUtils.damp(uniforms.uPick.value, grazing ? 1 : 0, 20, dt);
    uniforms.uLegPhase.value = phase + distance * 2 * Math.PI * 4 + (swimming ? time * 46 : 0);
    previous = time;
  };
}
