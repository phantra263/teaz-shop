import * as T from "three";
import type { FishKind } from "./fishSpecies";

type PhotoEntry = { uv?: string; uvLayout?: string; photo: string; relief: string; author: string; license: string; source: string };
const directory = import.meta.env.BASE_URL + "textures/fish/";
let index: Promise<Partial<Record<FishKind, PhotoEntry>>> | undefined;
const images = new Map<string, Promise<HTMLImageElement>>();

function loadImage(file: string) {
  let task = images.get(file);
  if (!task) {
    const image = new Image();
    image.decoding = "async";
    image.src = directory + file;
    task = image.decode().then(() => image).catch(error => { images.delete(file); throw error; });
    images.set(file, task);
  }
  return task;
}

function photoIndex() {
  index ??= fetch(directory + "manifest.json").then(response => {
    if (!response.ok) throw new Error("Fish photo manifest unavailable");
    return response.json() as Promise<Partial<Record<FishKind, PhotoEntry>>>;
  }).catch(() => { index = undefined; return {}; });
  return index;
}

export async function loadFishUvPhoto(kind: FishKind) {
  const entry = (await photoIndex())[kind];
  if (entry?.uvLayout !== "teaz-body-v1" || entry.uv !== kind + ".png") return null;
  const map = new T.Texture(await loadImage(entry.uv));
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export async function loadFishPhoto(kind: FishKind) {
  const entry = (await photoIndex())[kind];
  if (!entry) return null;
  const photo = await loadImage(entry.photo);
  const relief = await loadImage(entry.relief).catch(() => undefined);
  const map = new T.Texture(photo);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const bump = relief ? new T.Texture(relief) : undefined;
  if (bump) bump.needsUpdate = true;
  return { map, bump, entry };
}
