export const scapePresets = {
  natural: { label: "Tự nhiên rậm rạp", density: 3.4, rocks: 24 },
  iwagumi: { label: "Bố cục đá Iwagumi", density: 2.7, rocks: 29 },
  dutch: { label: "Rừng thủy sinh Hà Lan", density: 4, rocks: 19 },
} as const;
export type ScapePreset = keyof typeof scapePresets;
export type ScapeSettings = { preset: ScapePreset; density: number; rocks: number; seed: number };
export const defaultScape: ScapeSettings = { preset: "natural", density: 3.4, rocks: 24, seed: 364971 };

export const scapeItems = {
  amano: { label: "Tép Amano", surface: false, epiphyte: true },
  blueShrimp: { label: "Tép xanh dương", surface: false, epiphyte: true },
  beeShrimp: { label: "Tép ong đỏ", surface: false, epiphyte: true },
  fanShrimp: { label: "Tép quạt", surface: false, epiphyte: true },
  shrimp: { label: "Tép đỏ", surface: false, epiphyte: true },
  snail: { label: "Ốc Nerite", surface: false, epiphyte: false },
  mound: { label: "Gò đất", surface: false, epiphyte: false },
  seiryu: { label: "Đá tai mèo lớn", surface: true, epiphyte: false },
  rock: { label: "Đá trung", surface: true, epiphyte: false },
  pebble: { label: "Đá cuội", surface: true, epiphyte: false },
  wood: { label: "Lũa nhánh", surface: true, epiphyte: false },
  anubias: { label: "Ráy", surface: false, epiphyte: true },
  java: { label: "Dương xỉ Java", surface: false, epiphyte: true },
  crypt: { label: "Tiêu thảo", surface: false, epiphyte: false },
  rotala: { label: "Vảy ốc đỏ", surface: false, epiphyte: false },
  ribbon: { label: "Lá hẹ", surface: false, epiphyte: false },
  hairgrass: { label: "Ngưu mao chiên", surface: false, epiphyte: false },
  moss: { label: "Rêu Java", surface: false, epiphyte: true },
} as const;
export type ScapeItemKind = keyof typeof scapeItems;
export type ScapePose = { position: [number, number, number]; normal: [number, number, number] };
export type PlacedScapeItem = ScapePose & { id: string; kind: ScapeItemKind; rotation: number; scale: number };
