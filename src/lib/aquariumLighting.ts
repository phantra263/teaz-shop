import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export function lightWithRoom(renderer: T.WebGLRenderer, scene: T.Scene, intensity: number) {
  const room = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(room, .07);
  pmrem.dispose();
  room.dispose();
  scene.environment = reflection.texture;
  scene.environmentIntensity = intensity;
  return () => {
    scene.environment = null;
    reflection.dispose();
  };
}

type MeshShader = Parameters<T.Material["onBeforeCompile"]>[0];

export function projectWaterCaustics(shader: MeshShader, time: { value: number }, strength: number) {
  shader.uniforms.causticTime = time;
  shader.uniforms.causticStrength = { value: strength };
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 causticWorld;")
    .replace("#include <project_vertex>", `
      vec4 causticPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        causticPosition = instanceMatrix * causticPosition;
      #endif
      causticWorld = (modelMatrix * causticPosition).xyz;
      #include <project_vertex>`);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>
      varying vec3 causticWorld;
      uniform float causticTime, causticStrength;`)
    .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      vec2 causticUV = causticWorld.xz + causticWorld.y * vec2(.30,-.17);
      float waveA = sin(causticUV.x*4.9 + sin(causticUV.y*3.6 + causticTime*.72)*1.55 + causticTime*.53);
      float waveB = cos(causticUV.y*4.3 - cos(causticUV.x*3.2 - causticTime*.63)*1.39 - causticTime*.48);
      float focus = 1.0 - smoothstep(.035,.24,abs(waveA+waveB));
      vec3 waterUp = normalize((viewMatrix * vec4(0.0,1.0,0.0,0.0)).xyz);
      float facing = smoothstep(.08,.81,dot(normal,waterUp));
      float attenuation = exp(-max(0.0,4.5-causticWorld.y)*.16);
      reflectedLight.directDiffuse *= 1.0 + focus*facing*attenuation*causticStrength;
      reflectedLight.directSpecular *= 1.0 + .55*focus*facing*attenuation*causticStrength;`);
}
