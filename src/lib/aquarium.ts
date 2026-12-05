import { createSwimRoute } from "./aquariumSwim";
import { aquariumSizeCm, fishKinds, fishPigment, fishSpecies } from "./fishSpecies";
import type { FishCounts, FishKind } from "./fishSpecies";
const TAU = 2 * Math.PI;
export type PlantKind = "fern" | "anubias" | "red";
export type AquariumPlant = { id: string; kind: PlantKind; x: number; depth: number };


export function plantPosition(plant: AquariumPlant, width: number, height: number) {
  return { x: plant.x * width, y: (.7 + plant.depth * .25) * height, scale: Math.min(height, width * 1.25) * (.095 + plant.depth * .14) };
}

function paintPlant(ctx: CanvasRenderingContext2D, plant: AquariumPlant, width: number, height: number, time: number, selected: boolean) {
  const { x, y, scale } = plantPosition(plant, width, height);
  const palette = plant.kind === "red" ? ["#702d2c", "#9b4141", "#d88461"] :
    plant.kind === "fern" ? ["#25533a", "#5a8a48", "#a9c975"] : ["#184637", "#3b7751", "#83a862"];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(4, 20, 12, .45)";
  ctx.beginPath();
  ctx.ellipse(0, .015, .35, .08, 0, 0, TAU);
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = "#daedb8";
    ctx.lineWidth = .018;
    ctx.setLineDash([.055, .04]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const broad = plant.kind === "anubias";
  for (let stem = 0; stem < 7; stem++) {
    const bend = (stem - 3) * (broad ? .2 : .17);
    const rise = .65 + Math.sin(stem * 2.4 + plant.x) * .27 + (broad ? 0 : .16);
    const sway = Math.sin(time * .85 + stem + plant.depth * 4) * .055;
    const end = bend + sway;
    ctx.strokeStyle = palette[1];
    ctx.lineWidth = .018;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(end * .23, -rise * .55, end, -rise);
    ctx.stroke();
    const levels = broad ? 3 : 6;
    for (let level = 1; level <= levels; level++) {
      const f = level / (levels + 1);
      const leafX = end * f * f;
      const length = (broad ? .28 : .22) * (1.12 - f * .57);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(leafX, -rise * f);
        ctx.rotate(side * (.59 + f * .4));
        const shade = ctx.createLinearGradient(0, 0, length * side, -length);
        shade.addColorStop(0, palette[0]);
        shade.addColorStop(.55, palette[1]);
        shade.addColorStop(1, palette[2]);
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(length * side * .13, -length * .79, length * side, -length);
        ctx.quadraticCurveTo(length * side * (broad ? 1.05 : .73), -length * .18, 0, 0);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function fishShape(ctx: CanvasRenderingContext2D, t: number, phase: number, kind: FishKind) {
  const gold = kind === "gold";
  const profile = fishSpecies[kind];
  const body = ctx.createLinearGradient(0, -7, 0, 7);
  body.addColorStop(0, profile.back);
  body.addColorStop(.48, profile.body);
  body.addColorStop(1, profile.body);

  const tail = Math.sin(t * (gold ? 6 : 9) + phase) * 3;
  ctx.fillStyle = profile.fin;
  ctx.globalAlpha *= .72;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.quadraticCurveTo(-19, -4 + tail, -24, -9 + tail);
  ctx.quadraticCurveTo(-21, tail, -24, 9 + tail);
  ctx.quadraticCurveTo(-17, 4 + tail, -11, 0);
  ctx.fill();
  ctx.globalAlpha /= .72;
  ctx.fillStyle = profile.fin;
  ctx.beginPath();
  ctx.moveTo(-6, -4);
  ctx.quadraticCurveTo(-5, -13, 1, -10);
  ctx.lineTo(6, -4);
  ctx.moveTo(3, 2);
  ctx.quadraticCurveTo(1, 11 + tail * .45, -5, 7);
  ctx.lineTo(-2, 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.bezierCurveTo(-5, -8, 10, -8, 15, -1);
  ctx.bezierCurveTo(16, 4, 4, 8, -13, 0);
  ctx.fillStyle = body;
  ctx.fill();

  if (kind === "rummy") {
    ctx.fillStyle = profile.accent;
    ctx.beginPath();
    ctx.ellipse(11, -.6, 4.7, 3.4, .13, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#252b30";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-23, -5 + tail);
    ctx.lineTo(-14, 0);
    ctx.lineTo(-23, 5 + tail);
    ctx.stroke();
  } else {
    ctx.strokeStyle = profile.stripe;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.quadraticCurveTo(0, -2, 10, -1.6);
    ctx.stroke();
    if (["neon", "golden", "green", "cardinal", "black"].includes(kind)) {
      ctx.strokeStyle = profile.accent;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-11, 1.6);
      ctx.quadraticCurveTo(-4, 4, kind === "cardinal" || kind === "black" ? 11 : 1, 2);
      ctx.stroke();
    }
  }

  ctx.fillStyle = "#112029";
  ctx.beginPath();
  ctx.arc(10.5, -1.3, 1.7, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f2f8e9";
  ctx.fillRect(10.7, -2.3, .85, .85);
}

export function drawCatalogFish(canvas: HTMLCanvasElement, kind: FishKind) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { shape, fins, fin, stripe } = fishSpecies[kind];
  const height = Math.min(.52, shape[1] * 2.5);
  const wideTail = fins === "fan" || fins === "long" || fins === "angel";
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width * .56, canvas.height * .49);
  const scale = Math.min(canvas.width * .30, canvas.height * .77);
  ctx.scale(scale, scale);
  ctx.fillStyle = fin;
  ctx.globalAlpha = .85;
  ctx.beginPath();
  ctx.moveTo(-.49, 0);
  if (wideTail) {
    ctx.bezierCurveTo(-.73, -.09, -1.1, -.58, -1.12, -.34);
    ctx.quadraticCurveTo(-1.39, 0, -1.12, .35);
    ctx.bezierCurveTo(-1.08, .54, -.71, .08, -.49, 0);
  } else {
    ctx.quadraticCurveTo(-.88, -.10, -1.15, -.29);
    ctx.quadraticCurveTo(-1.06, -.08, -.98, 0);
    ctx.quadraticCurveTo(-1.06, .10, fins === "sword" ? -1.39 : -1.15, .27);
    ctx.quadraticCurveTo(-.80, .15, -.49, 0);
  }
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(.28, -height * .62);
  ctx.bezierCurveTo(.01, -height * 2.0, -.22, -height * 1.83, -.46, -height * .54);
  ctx.moveTo(.09, height * .74);
  ctx.bezierCurveTo(-.06, height * (fins === "skirt" || fins === "angel" ? 2.2 : 1.59),
    -.42, height * 1.76, -.48, height * .55);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-.57, 0);
  ctx.bezierCurveTo(-.32, -height * 1.22, .48, -height * 1.36, .70, -.03);
  ctx.bezierCurveTo(.72, height * .94, -.20, height * 1.38, -.57, 0);
  ctx.clip();
  const count = 66;
  for (let y = 0; y < 26; y++) for (let x = 0; x < count; x++) {
    ctx.fillStyle = fishPigment(kind, x / (count - 1) * 2 - 1, 1 - y / 12.5);
    ctx.fillRect(-.58 + x * .020, -height * 1.12 + y * height * .095, .023, height * .105);
  }
  const light = ctx.createLinearGradient(0, -height, 0, height);
  light.addColorStop(0, "#0a181864"); light.addColorStop(.49, "#faf4df23"); light.addColorStop(1, "#07141848");
  ctx.fillStyle = light;
  ctx.fillRect(-.59, -height * 1.4, 1.4, height * 2.8);
  ctx.restore();
  ctx.fillStyle = stripe;
  ctx.beginPath();
  ctx.arc(.526, -.036, .062, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#10131b";
  ctx.beginPath();
  ctx.arc(.541, -.039, .040, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function paintFishSprite(ctx: CanvasRenderingContext2D, sprite: HTMLImageElement | HTMLCanvasElement, time: number, phase: number, gold: boolean) {
  const length = gold ? 51 : 47;
  const sourceWidth = "naturalWidth" in sprite ? sprite.naturalWidth : sprite.width;
  const sourceHeight = "naturalHeight" in sprite ? sprite.naturalHeight : sprite.height;
  const fishHeight = length * sourceHeight / sourceWidth;
  const left = -length * .58;
  const top = -fishHeight / 2;
  const tailPixels = Math.round(sourceWidth * (gold ? .42 : .32));
  const tailWidth = length * tailPixels / sourceWidth;
  const strips = 12;
  ctx.drawImage(sprite, tailPixels, 0, sourceWidth - tailPixels, sourceHeight,
    left + tailWidth, top, length - tailWidth, fishHeight);
  for (let i = strips - 1; i >= 0; i--) {
    const start = Math.floor(i * tailPixels / strips);
    const next = Math.floor((i + 1) * tailPixels / strips);
    const end = Math.min(tailPixels + 1, next + 1);
    const flex = 1 - (start + next) / (2 * tailPixels);
    const wave = Math.sin(time * (gold ? 7 : 10) + phase - flex * 1.25);
    ctx.drawImage(sprite, start, 0, end - start, sourceHeight,
      left + start / sourceWidth * length, top + wave * flex * flex * (gold ? 4 : 2.4),
      (end - start) / sourceWidth * length, fishHeight);
  }
}

export function mountAquarium(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  let fish: { phase: number; route: ReturnType<typeof createSwimRoute>; kind: FishKind }[] = [];
  let plants: AquariumPlant[] = [];
  let selected: string | null = null;
  let viewpoint = 0;
  let width = 0;
  let height = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  let paused = true;
  let disposed = false;
  const sprites = { neon: new Image(), gold: new Image() };
  const previews = new Map<FishKind, HTMLCanvasElement>();
  const studioSprites = new Map<FishKind, HTMLCanvasElement>();
  const requestedPortraits = new Set<FishKind>();
  for (const name of ["neon", "gold"] as const) {
    sprites[name].decoding = "async";
    sprites[name].onload = () => paint();
    sprites[name].src = `/aquarium-${name}.webp`;
  }

  function paint() {
    if (!ctx || !width || !height) return;
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < 24; i++) {
      const y = ((i * .079 + time * (.018 + i % 4 * .003)) % 1);
      const x = .13 + (i % 4) * .23 + Math.sin(y * 8 + i) * .025;
      ctx.beginPath();
      ctx.arc(x * width, (1 - y) * height, 1 + (i % 5) * .56, 0, TAU);
      ctx.strokeStyle = `rgba(195, 247, 220, ${.14 * Math.sin(y * Math.PI)})`;
      ctx.stroke();
    }
    const layers = [
      ...fish.map(fish => {
        const motion = fish.route(time);
        return { fish, motion, depth: .5 + motion.z / 6 };
      }),
      ...plants.map(plant => ({ plant, depth: plant.depth })),
    ].sort((a, b) => a.depth - b.depth);
    for (const layer of layers) {
      if ("plant" in layer) {
        paintPlant(ctx, layer.plant, width, height, time, layer.plant.id === selected);
        continue;
      }
      const { phase, kind } = layer.fish;
      const { depth, motion } = layer;
      const x = (.5 + motion.x / 12.8 + viewpoint * (.006 + depth * .035)) * width;
      const y = (.75 - motion.y * .127 + (depth - .5) * .12) * height;
      const direction = motion.vx / Math.max(.01, Math.hypot(motion.vx, motion.vz));
      const facing = direction < 0 ? -1 : 1;
      const legacySprite = kind === "gold" || kind === "neon" ? sprites[kind] : undefined;
      const portrait = studioSprites.get(kind);
      const sprite = portrait ?? (legacySprite?.complete && legacySprite.naturalWidth ? legacySprite : undefined);
      const sourceLength = portrait ? 37 : sprite ? (kind === "gold" ? 51 : 47) : 39;
      const size = width * fishSpecies[kind].lengthCm / aquariumSizeCm.length / sourceLength * (.76 + depth * .24);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-Math.atan2(motion.vy, .5 + Math.abs(motion.vx)) * facing);
      ctx.scale(facing * size * (.1 + .9 * Math.sqrt(Math.abs(direction))), size);
      ctx.globalAlpha = .47 + depth * .49;
      if (sprite) paintFishSprite(ctx, sprite, time, phase, kind === "gold");
      else if (fishSpecies[kind].pattern) {
        let preview = previews.get(kind);
        if (!preview) {
          preview = document.createElement("canvas");
          preview.width = 210;
          preview.height = 90;
          drawCatalogFish(preview, kind);
          previews.set(kind, preview);
        }
        ctx.drawImage(preview, -24, -10, 48, 20);
      } else fishShape(ctx, time, phase, kind);
      ctx.restore();
    }
  }

  function tick(now: number) {
    time += last ? Math.min((now - last) / 1000, .05) : 0;
    last = now;
    paint();
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx?.setTransform(scale, 0, 0, scale, 0, 0);
    paint();
  }

  function update() {
    cancelAnimationFrame(frame);
    last = 0;
    if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  document.addEventListener("visibilitychange", update);
  resize();
  return {
    setFish(counts: FishCounts) {
      fish = fishKinds.flatMap((kind, school) => Array.from({ length: counts[kind] }, (_, index) => ({
        phase: (index % 9) * .34 + Math.floor(index / 9) * 2.21 + school * .96,
        route: createSwimRoute(school, index, fishSpecies[kind].speed, fishSpecies[kind].layer, fishSpecies[kind].lengthCm),
        kind,
      })));
      for (const kind of fishKinds) {
        if (!counts[kind] || requestedPortraits.has(kind)) continue;
        requestedPortraits.add(kind);
        void import("./aquariumPortrait").then(({ fishCatalogPortrait }) => fishCatalogPortrait(kind)).then(image => {
          if (disposed) return;
          studioSprites.set(kind, image);
          paint();
        }).catch(() => {});
      }
      paint();
    },
    setPlants(value: AquariumPlant[], active: string | null) { plants = value; selected = active; paint(); },
    setView(value: number) { viewpoint = value; paint(); },
    setPaused(value: boolean) { paused = value; update(); },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      for (const sprite of Object.values(sprites)) sprite.onload = null;
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", update);
    },
  };
}
