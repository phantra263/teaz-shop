import { aquariumVarieties } from "./aquariumVarieties";
import type { AquariumGroup, FinStyle, FishPattern } from "./aquariumVarieties";

export const aquariumSizeCm = { length: 120, depth: 60, height: 45 };

const photoSpecies = {
  neon: { name: "Cá neon thường", scientific: "Paracheirodon innesi", description: "Sọc xanh lam, dải đỏ ở nửa sau thân.", body: "#b5c8cc", back: "#384d4a", stripe: "#28bbff", accent: "#dc283d", fin: "#b2c9ca", shape: [.38, .095, .067], lengthCm: 3.2, layer: 2.1, speed: .59, max: 45, initial: 21 },
  cardinal: { name: "Cá neon vua", scientific: "Paracheirodon axelrodi", description: "Dải đỏ kéo dài gần hết bụng.", body: "#abc2c9", back: "#424f3a", stripe: "#3298ff", accent: "#ec283c", fin: "#b4c8cc", shape: [.40, .105, .065], lengthCm: 3.9, layer: 1.8, speed: .53, max: 18, initial: 0 },
  rummy: { name: "Cá hồng mũi", scientific: "Petitella bleheri", description: "Đầu đỏ, thân bạc, đuôi sọc đen trắng.", body: "#d4d9d0", back: "#67776e", stripe: "#a4beb9", accent: "#ef342e", fin: "#e5e6df", shape: [.42, .091, .063], lengthCm: 4.7, layer: 1.35, speed: .67, max: 18, initial: 0 },
  ember: { name: "Cá tetra hổ phách", scientific: "Hyphessobrycon amandae", description: "Thân nhỏ, màu hổ phách và vây cam.", body: "#e7752c", back: "#ae4627", stripe: "#ffae58", accent: "#f38844", fin: "#ef965c", shape: [.34, .115, .065], lengthCm: 2.3, layer: 1.65, speed: .44, max: 18, initial: 0 },
  glowlight: { name: "Cá tetra tia sáng", scientific: "Hemigrammus erythrozonus", description: "Sọc cam mảnh trên thân bạc trong.", body: "#bcbab0", back: "#77796b", stripe: "#ff8632", accent: "#e98144", fin: "#cfc9bc", shape: [.39, .086, .054], lengthCm: 4.0, layer: 1.45, speed: .52, max: 18, initial: 0 },
  black: { name: "Cá neon đen", scientific: "Hyphessobrycon herbertaxelrodi", description: "Sọc bạc nằm ngay trên dải đen rộng.", body: "#c0c5b7", back: "#5c6652", stripe: "#eff5c9", accent: "#172222", fin: "#aab9af", shape: [.38, .11, .063], lengthCm: 4.1, layer: 2.55, speed: .55, max: 18, initial: 0 },
  green: { name: "Cá neon xanh lục", scientific: "Paracheirodon simulans", description: "Sọc xanh ngọc dài và vệt đỏ nhạt.", body: "#a5bcb8", back: "#344b46", stripe: "#19e7b5", accent: "#b45b50", fin: "#a6beba", shape: [.36, .085, .057], lengthCm: 2.6, layer: 2.3, speed: .60, max: 18, initial: 0 },
  golden: { name: "Cá neon vàng", scientific: "Paracheirodon innesi · biến thể vàng", description: "Thân kem vàng, sọc xanh nhạt và đuôi đỏ.", body: "#ded09a", back: "#a39665", stripe: "#82ead6", accent: "#da563a", fin: "#e2dbbb", shape: [.37, .095, .063], lengthCm: 3.2, layer: 2.08, speed: .56, max: 18, initial: 0 },
  gold: { name: "Cá vàng", scientific: "Carassius auratus", description: "Thân tròn, vây rộng và bơi chậm.", body: "#eb963e", back: "#bc5323", stripe: "#ffe2a1", accent: "#e68534", fin: "#eab26b", shape: [.38, .145, .108], lengthCm: 15, layer: 2.4, speed: .40, max: 18, initial: 6 },
};

type PhotoFishKind = keyof typeof photoSpecies;
type VarietyKind = keyof typeof aquariumVarieties;
export type FishKind = PhotoFishKind | VarietyKind;
export type FishCounts = Record<FishKind, number>;

type FishProfile = (typeof photoSpecies)[PhotoFishKind] & {
  group: AquariumGroup; fins: FinStyle; pattern?: FishPattern; hasPhoto: boolean;
};
const silhouettes: Partial<Record<AquariumGroup, [number, number, number]>> = {
  Rasbora: [.40, .092, .058], Danio: [.42, .078, .052], Barb: [.39, .148, .082],
  "Bảy màu": [.35, .088, .063], "Molly, mún, kiếm": [.39, .136, .08], Betta: [.37, .125, .07],
  Sặc: [.37, .172, .077], "Ông tiên": [.32, .205, .066], "Cá đĩa": [.31, .255, .076],
  "Phượng hoàng": [.39, .141, .083], "Cầu vồng": [.4, .15, .082], "Cá chuột": [.40, .126, .082],
};
const legacyGroups = Object.fromEntries(Object.entries(photoSpecies).map(([id, profile]) => [id, {
  ...profile, group: id === "gold" ? "Cá khác" : "Tetra", fins: "fork", hasPhoto: id !== "golden",
}])) as Record<PhotoFishKind, FishProfile>;
const newGroups = Object.fromEntries<FishProfile>(Object.entries(aquariumVarieties).map(([id, profile]): [string, FishProfile] => {
  const { group, body, stripe, fins } = profile;
  const shape: [number, number, number] = silhouettes[group] ?? (fins === "skirt" ? [.34, .17, .07] : [.39, .11, .067]);
  const solitary = group === "Betta" || group === "Ông tiên" || group === "Cá đĩa" || group === "Phượng hoàng";
  return [id, {
    ...profile, shape, back: body, accent: stripe,
    layer: group === "Cá chuột" ? .55 : group === "Bảy màu" || group === "Sặc" || group === "Danio" ? 2.87 : solitary ? 1.80 : 2.21,
    speed: solitary ? .36 : group === "Danio" ? .68 : .54,
    max: group === "Betta" ? 1 : solitary ? 6 : 18, initial: 0, hasPhoto: false,
  }];
})) as Record<VarietyKind, FishProfile>;

export const fishSpecies: Record<FishKind, FishProfile> = { ...legacyGroups, ...newGroups };
export const photoFishKinds = Object.keys(photoSpecies) as PhotoFishKind[];
export const fishKinds: readonly FishKind[] = ["neon", "cardinal", "rummy", "ember"];

export function fishPigment(kind: FishKind, x: number, y: number) {
  const { back, body, stripe, accent, pattern, group } = fishSpecies[kind];
  if (pattern) {
    if (kind === "denison" && x > .04 && y > .06 && y < .36) return "#dc463b";
    if (kind === "mickey" && (x + .68) ** 2 + (y + .02) ** 2 < .075) return stripe;
    if (pattern === "stripe" && Math.abs(x) < .91) {
      if (group === "Danio" ? Math.cos((y + .10) * 19) > .43 : Math.abs(y + .04 + .09 * x * x) < .16) return stripe;
    }
    if (pattern === "bars" && Math.abs(x) < .89 && Math.cos(x * (group === "Danio" ? 30 : 15) + y * .48) > .48) return stripe;
    if (pattern === "spots" && (Math.sin(x * 28 + Math.sin(y * 23)) * Math.cos(y * 25 - x * 7)) > .66) return stripe;
    if (pattern === "wedge" && x < .02 && x > -.91 && Math.abs(y + .03) < .57 * (x + .94)) return stripe;
    if (pattern === "shoulder" && ((x - .31) * 1.6) ** 2 + (y + .04) ** 2 < .08) return stripe;
    if (pattern === "split" && x < -.13 + .14 * Math.sin(y * 3)) return stripe;
    if (pattern === "patched" && Math.sin(x * 10 + y * 5) + Math.cos(x * 7 - y * 9) > .44) return stripe;
    if (pattern === "neon") {
      if (Math.abs(y - .25 + .09 * x * x) < .105) return stripe;
      if (x < -.08 && y < -.13 && y > -.60) return "#dc283d";
    }
    return body;
  }
  if (kind === "rummy" && x > .59 - .09 * y) return accent;
  if (kind === "black" && y > -.28 && y < .05 && Math.abs(x) < .78) return accent;
  if ((kind === "cardinal" && x < .65 || kind === "green" && x < -.39 ||
    (kind === "neon" || kind === "golden") && x < -.08) && y < -.14 && y > -.66) return accent;
  const stripeY = kind === "black" ? .12 : .25;
  if (kind !== "gold" && kind !== "rummy" && Math.abs(x) < .84 &&
    Math.abs(y - stripeY + .09 * x * x) < .09) return stripe;
  return y > .51 ? back : body;
}
