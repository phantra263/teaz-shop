import * as T from "three";
import type { ShrimpKind } from "./aquariumShrimp";

const profiles = {
  shrimp: [0, "#d91e18", "#f4714d", .35],
  blueShrimp: [1, "#0d3b8c", "#48a5ff", .35],
  amano: [2, "#a5aa8a", "#d9d9b3", .65],
  beeShrimp: [3, "#cc1b1b", "#f5f5f0", .15],
  fanShrimp: [4, "#8c5832", "#ecd29a", .15],
} as const;

export function shrimpPbr(source: T.Material, kind: ShrimpKind) {
  const material = source instanceof T.MeshPhysicalMaterial ? source.clone() : new T.MeshPhysicalMaterial();
  if (!(source instanceof T.MeshPhysicalMaterial) && source instanceof T.MeshStandardMaterial) {
    // Copy only the standard PBR fields. Keep imported maps and their UV transforms.
    T.MeshStandardMaterial.prototype.copy.call(material, source);
    material.defines = { STANDARD: "", PHYSICAL: "" };
  }
  const [pattern, color, accent, transmission] = profiles[kind];
  material.transmission = transmission;
  material.clearcoat = Math.max(.75, material.clearcoat);
  material.roughness = Math.min(.35, material.roughness);
  if (kind === "amano") {
    material.opacity = .85;
    material.transparent = true;
    material.depthWrite = false;
  }
  return { material, pattern, color: new T.Color(color), accent: new T.Color(accent) };
}

export const shrimpPattern = `
  vec3 p = vShrimpAnatomy;
  vec3 original = diffuseColor.rgb;
  float luma = dot(original, vec3(.2126, .7152, .0722));
  float detail = clamp(.26 + pow(max(luma, 0.0), .55) * 1.20, .26, 1.46);
  float back = smoothstep(.46, .82, p.y);
  float legs = 1.0 - smoothstep(.10, .33, p.y);
  float wavy = sin(p.y * 24.0 + p.z * 15.0) * .11 + sin(p.x * 38.0) * .08;
  float streak = sin(p.z * 113.0 + sin(p.y * 62.0) * 1.6) * sin(p.y * 83.0 + p.x * 46.0);
  vec3 tint = uShrimpColor;
  float porcelainBand = 0.0;
  if (uShrimpPattern < .5) {
    diffuseColor.rgb = mix(uShrimpColor * detail, original, .80);
  } else {
    if (uShrimpPattern < 1.5) {
      tint = mix(tint, uShrimpAccent, back * .38 + legs * .27 + max(streak, 0.0) * .09);
    } else if (uShrimpPattern < 2.5) {
      float row = 1.0 - smoothstep(.13, .23, abs(fract(p.y * 12.0 + .08) - .5));
      float dash = 1.0 - smoothstep(.25, .35, abs(fract(p.z * 18.0 + floor(p.y * 12.0) * .39 + wavy) - .5));
      float flank = smoothstep(.25, .34, p.y) * (1.0 - smoothstep(.56, .67, p.y));
      tint = mix(mix(tint, uShrimpAccent, back * .55 + legs * .20), vec3(.105,.034,.018), row * dash * flank * .83);
    } else if (uShrimpPattern < 3.5) {
      float band = smoothstep(-.10, .10, sin((p.z + .04) * 36.0 + wavy * 3.0 + legs * p.y * 50.0));
      porcelainBand = band;
      tint = mix(tint, uShrimpAccent, band);
      detail = mix(detail, .84 + luma * .14, band * .86);
    } else {
      float ridge = back * (1.0 - smoothstep(.014, .062, abs(p.x + wavy * .025)));
      tint = mix(tint * (.87 + streak * .15), uShrimpAccent, max(ridge, legs * .22));
    }
    diffuseColor.rgb = tint * detail;
  }
`;
