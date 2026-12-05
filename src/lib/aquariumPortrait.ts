import { lightWithRoom } from "./aquariumLighting";
import * as T from "three";
import { createGlbFishLibrary } from "./aquariumGlbFish";
import { fishKinds, fishSpecies } from "./fishSpecies";
import type { FishKind } from "./fishSpecies";

const width = 336, height = 144, aspect = width / height;
const cache = new Map<FishKind, Promise<HTMLCanvasElement>>(); // In-memory only. New models render on page reload.

function createStudio() {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setSize(width, height, false);
  renderer.setClearColor(0, 0);
  renderer.transmissionResolutionScale = .55;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.23;
  const scene = new T.Scene();
  const disposeRoom = lightWithRoom(renderer, scene, .72);
  const camera = new T.OrthographicCamera();
  const key = new T.DirectionalLight("#fff4df", 3.2);
  key.position.set(1.3, 2.8, 3.6);
  const rim = new T.DirectionalLight("#91d6ff", 2.2);
  rim.position.set(-1.5, 1.2, -3.4);
  scene.add(key, rim, new T.HemisphereLight("#e5f5fc", "#5b4c45", 1.63));

  const models = createGlbFishLibrary();

  async function render(kind: FishKind) {
    const fish = await models.build(kind);
    const stage = new T.Group();
    fish.group.scale.multiplyScalar(1 / fishSpecies[kind].lengthCm);
    stage.add(fish.group);
    stage.rotation.set(.025, -.16, .04);
    scene.add(stage);
    fish.pose(.12, .65, .28, .25, .15, .28);
    const bounds = new T.Box3().setFromObject(stage);
    const center = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    const halfHeight = Math.max(size.y * .65, size.x / aspect * .63);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.bottom = -halfHeight;
    camera.top = halfHeight;
    camera.position.copy(center).add(new T.Vector3(.07, .052, 2.3));
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    const image = document.createElement("canvas");
    image.width = width;
    image.height = height;
    try {
      renderer.render(scene, camera);
      image.getContext("2d")?.drawImage(renderer.domElement, 0, 0);
      return image;
    } finally {
      scene.remove(stage);
      fish.dispose();
    }
  }

  return {
    render,
    dispose() {
      models.dispose();
      disposeRoom();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

let studio: ReturnType<typeof createStudio> | undefined;
let unavailable = false;
let idle: ReturnType<typeof setTimeout> | undefined;
const jobs: (() => Promise<void>)[] = [];
let rendering = false;

async function renderNext() {
  await jobs.shift()?.();
  if (jobs.length) requestAnimationFrame(() => void renderNext());
  else {
    rendering = false;
    idle = setTimeout(() => { studio?.dispose(); studio = undefined; }, 3000);
  }
}

export function fishCatalogPortrait(kind: FishKind) {
  let image = cache.get(kind);
  if (!image) {
    image = new Promise((resolve, reject) => {
      jobs.push(async () => {
        try {
          if (unavailable) throw new Error("WebGL preview unavailable");
          studio ??= createStudio();
          resolve(await studio.render(kind));
        } catch (error) {
          if (!studio) unavailable = true;
          cache.delete(kind);
          reject(error);
        }
      });
      if (!rendering) {
        rendering = true;
        clearTimeout(idle);
        requestAnimationFrame(() => void renderNext());
      }
    });
    cache.set(kind, image);
  }
  return image;
}

// Fill the thumbnail cache after the visible previews have had a chance to enqueue.
export function warmFishCatalog(signal: AbortSignal) {
  let next = 0;
  const schedule = (callback: () => void, timeout: number) => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(callback, { timeout });
    else window.setTimeout(callback, 80);
  };
  const warmNext = async () => {
    if (signal.aborted || unavailable || next >= fishKinds.length) return;
    const kind = fishKinds[next++];
    try {
      await fishCatalogPortrait(kind);
    } catch {
      // A single broken external model should not stop the rest of the catalog.
    }
    if (!signal.aborted) schedule(() => void warmNext(), 500);
  };
  schedule(() => void warmNext(), 1500);
}
