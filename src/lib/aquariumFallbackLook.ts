import * as T from "three";
import { fishSpecies } from "./fishSpecies";
import type { FishKind } from "./fishSpecies";

const smooth = T.MathUtils.smoothstep;
const lerp = T.MathUtils.lerp;
const band = (distance: number, width: number, softness = .018) =>
  1 - smooth(Math.abs(distance), width, width + softness);

export function describeFallback(kind: FishKind) {
  const fish = fishSpecies[kind];
  const [genus] = fish.scientific.split(" ");
  const text = (fish.name + " " + fish.description).toLocaleLowerCase("vi");
  const albino = text.includes("bạch tạng");
  const metallic = /ánh kim|ánh điện|bạch kim|ngọc trai|moscow/.test(text);
  const pattern = fish.pattern ?? (/khoang|sọc đứng|sọc dọc xanh ngọc/.test(text) ? "bars"
    : /chấm|lốm đốm/.test(text) ? "spots" : /sọc.*dọc thân/.test(text) ? "stripe" : "plain");
  const barb = ["Puntigrus", "Pethia", "Barbodes"].includes(genus);
  const slim = fish.group === "Danio" || fish.group === "Rasbora" || genus === "Sahyadria";
  const flowing = (genus === "Poecilia" && fish.group === "Bảy màu") || genus === "Betta";
  const shortFins = /plakat|vây ngắn/.test(text);
  const long = fish.fins === "long";
  const tall = fish.group === "Ông tiên" || fish.group === "Cá đĩa";
  return {
    pattern, albino, metallic,
    height: barb ? 1.45 : slim ? .85 : kind === "altum" ? 1.16 : flowing ? .86 : 1,
    width: tall ? .83 : slim ? .90 : 1,
    tailLength: shortFins ? .82 : flowing && (long || fish.fins === "fan") ? 1.8 : long ? 1.26 : 1,
    tailHeight: shortFins ? .84 : flowing && (long || fish.fins === "fan") ? 1.6 : long ? 1.18 : 1,
    discus: fish.group === "Cá đĩa",
    finColor: fish.fin,
    stripeColor: fish.stripe,
    dorsal: fish.fins === "sail" ? 1.20 : 1,
    anal: fish.fins === "skirt" ? 1.26 : 1,
    genus,
  };
}

export function fallbackSkin(kind: FishKind, look: ReturnType<typeof describeFallback>) {
  const fish = fishSpecies[kind];
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(canvas.width, canvas.height);
  const body = new T.Color(fish.body);
  const marking = new T.Color(fish.stripe);
  const belly = body.clone().lerp(new T.Color("#ebddca"), look.albino ? .47 : .32);
  const iris = new T.Color(look.albino ? "#af504a" : "#b8995a");
  const pupil = new T.Color(look.albino ? "#641f2b" : "#080b10");
  const red = new T.Color("#c63835");
  const pale = new T.Color("#d8e4d9");
  const turquoise = new T.Color(kind === "heckel" ? "#507b82" : "#1ca5ce");
  const ink = new T.Color("#26201d");
  const color = new T.Color(), rgb = new T.Color();
  const tiger = look.genus === "Puntigrus";
  const zebra = fish.scientific === "Danio rerio";
  const isRam = look.genus === "Mikrogeophagus";
  const isAngel = look.genus === "Pterophyllum";
  const seed = [...kind].reduce((hash, letter) => Math.imul(hash, 31) + letter.charCodeAt(0) | 0, 0);
  const heckelBars = [-.81, -.64, -.45, -.25, -.01, .19, .38, .58, .78];
  const bars = tiger ? [-.72, -.28, .23, .71]
    : isAngel ? (kind === "zebraAngel" ? [-.69, -.43, -.14, .15, .42, .72] : [-.64, -.21, .23, .72])
      : kind === "blackSkirt" ? [.26, .53] : null;
  const spotColumns = look.genus === "Danio" ? 20 : isRam ? 25 : 15;
  const spotRows = 13;
  for (let j = 0; j < canvas.height; j++) {
    const y = 1 - 2 * (j + .5) / canvas.height;
    const flank = 1 - smooth(Math.abs(y), .76, .99);
    for (let i = 0; i < canvas.width; i++) {
      const x = 2 * (i + .5) / canvas.width - 1;
      color.copy(body).lerp(belly, smooth(-y, .15, .96)).multiplyScalar(1 - smooth(y, .18, 1) * .47);
      let mask = 0;
      switch (look.pattern) {
        case "bars": {
          const curve = x + y * .055 + y * y * .055;
          mask = bars ? bars.reduce((highest, center) => Math.max(highest, band(curve - center, tiger ? .066 : .048)), 0)
            : band(Math.sin(curve * (kind === "heckel" ? 14 : 22)), .37, .22);
          if (!bars) mask *= 1 - smooth(Math.abs(x), .84, .96);
          break;
        }
        case "stripe": {
          const line = y + .085 + .11 * x * x;
          mask = zebra ? band(Math.sin((line + .03) * 15), .53, .29) * flank
            : band(line, kind === "odessa" ? .22 : kind === "whiteCloud" ? .042 : .096);
          mask *= 1 - smooth(x, .75, .94);
          break;
        }
        case "spots": {
          const row = (y + 1) * .5 * spotRows;
          const col = (x + 1) * .5 * spotColumns + (Math.floor(row) % 2) * .5;
          const hash = Math.imul(Math.floor(col) + seed, 1597334677) ^ Math.imul(Math.floor(row), 3812015801);
          const jitterX = ((hash & 255) / 255 - .5) * .47;
          const jitterY = (((hash >>> 8) & 255) / 255 - .5) * .49;
          const radius = .12 + ((hash >>> 16) & 255) / 255 * (kind === "galaxy" || isRam ? .12 : .22);
          mask = band(Math.hypot(col % 1 - .5 - jitterX, row % 1 - .5 - jitterY), radius, .07)
            * flank * (1 - smooth(x, .46, .74));
          break;
        }
        case "wedge": {
          const edge = .40 * smooth(x, -.95, -.25);
          mask = band(y + .12, edge, .065) * (1 - smooth(x, -.15, .08)) * smooth(x, -.995, -.88);
          break;
        }
        case "shoulder": mask = band(Math.hypot((x - .27) * 1.32, y + .07), .125, .07); break;
        case "split": mask = 1 - smooth(x + .11 * Math.sin(y * 3), -.27, .14); break;
        case "patched": mask = smooth(Math.sin(x * 9 + y * 5) + Math.cos(x * 7 - y * 8), .24, .88); break;
        case "neon": mask = band(y - .20 + .08 * x * x, .073); break;
      }
      if (look.discus) {
        const curve = x + .075 * y * y + .042 * y;
        const dark = heckelBars.reduce((peak, center, index) => Math.max(peak,
          band(curve - center, kind === "heckel" && index === 4 ? .075 : .024, .022)
          * (kind === "heckel" && [0, 4, 8].includes(index) ? 1 : .57)), 0);
        const line = y * 24 + 1.55 * Math.sin(x * 5 + y * 3);
        const distortion = kind === "discus" ? 1.05 * Math.sin(x * 20 - y * 8) + .55 * Math.sin(x * 11 + y * 16) : 0;
        const blue = band(Math.sin(line + distortion), .37, .31);
        const accents = kind === "discus" || kind === "royalBlueDiscus" ? .97
          : .38 * Math.max(smooth(Math.abs(y), .35, .84), smooth(x, .43, .83));
        if (kind !== "discus") color.lerp(ink, dark * flank * (kind === "heckel" ? .94 : .54));
        color.lerp(turquoise, blue * flank * accents * (1 - dark * (kind === "heckel" ? .78 : .25)));
      } else {
        color.lerp(marking, mask * flank * (look.albino ? .75 : .94));
      }
      if (kind === "denison") color.lerp(red, band(y - .25, .068) * smooth(x, -.12, .23));
      if (look.pattern === "neon") color.lerp(red, (1 - smooth(x, -.08, .01)) * band(y + .37, .20));
      if (kind === "ram" || kind === "bolivian") {
        color.lerp(ink, band(Math.hypot((x - .11) * 1.48, y + .03), .12, .06) * flank * .82);
      }
      const eyeHeight = fish.group === "Cá đĩa" ? .18 : .10;
      const eye = Math.hypot((x - .775) * 1.72, y - eyeHeight);
      color.lerp(fish.group === "Cá đĩa" ? red : iris, band(eye, .15, .022)).lerp(pupil, band(eye, .102, .011));
      color.lerp(pale, band(Math.hypot((x - .795) * 1.72, y - eyeHeight - .042), .027, .013) * .83);
      color.getRGB(rgb, T.SRGBColorSpace);
      const offset = (j * canvas.width + i) * 4;
      image.data[offset] = rgb.r * 255;
      image.data[offset + 1] = rgb.g * 255;
      image.data[offset + 2] = rgb.b * 255;
      image.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.flipY = false; // The bundled body UVs follow glTF's top-left convention.
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function neutralScaleRelief() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const row = j / 8;
    const column = i / 5 + Math.floor(row) % 2 * .5;
    const edge = Math.abs(Math.hypot(column % 1 - .5, row % 1 - .5) - .34);
    const strength = (1 - smooth(i / size, .66, .88)) * smooth(j / size, 0, .20)
      * (1 - smooth(j / size, .80, 1));
    const value = 128 + (1 - smooth(edge, .04, .15)) * 47 * strength;
    const offset = (j * size + i) * 4;
    data[offset] = data[offset + 1] = data[offset + 2] = value;
    data[offset + 3] = 255;
  }
  const map = new T.DataTexture(data, size, size);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function resizeFallbackGeometry(source: T.BufferGeometry, fin: boolean,
  look: ReturnType<typeof describeFallback>, style: (typeof fishSpecies)[FishKind]["fins"]) {
  const geometry = source.clone();
  const position = geometry.getAttribute("position");
  const morphs = geometry.morphAttributes.position ?? [];
  // The bundled fin mesh contains every fin; only the geometry aft of the peduncle is the caudal fin.
  function shape(x: number, y: number, z: number) {
    const tail = fin ? 1 - smooth(x, -.48, -.398) : 0;
    const body = 1 - smooth(x, .18, .36);
    const diamond = Math.exp(-((x - .025) ** 2) * 17);
    const height = lerp(1, look.height, body * (.70 + .30 * diamond));
    const sword = fin && style === "sword" && y < -.035 ? 1.38 : 1;
    const finSail = fin && y > .09 ? (look.dorsal - 1) * smooth(y, .09, .23)
      : fin && y < -.075 ? (look.anal - 1) * smooth(-y, .075, .24) : 0;
    return [x + Math.min(0, x + .40) * (look.tailLength * sword - 1) * tail,
      y * height * (lerp(1, look.tailHeight, tail) + finSail * (1 - tail)), z * lerp(1, look.width, body)] as const;
  }
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const base = shape(x, y, z);
    position.setXYZ(i, ...base);
    for (const morph of morphs) {
      const relative = geometry.morphTargetsRelative;
      const target = shape(morph.getX(i) + (relative ? x : 0), morph.getY(i) + (relative ? y : 0),
        morph.getZ(i) + (relative ? z : 0));
      morph.setXYZ(i, target[0] - (relative ? base[0] : 0), target[1] - (relative ? base[1] : 0),
        target[2] - (relative ? base[2] : 0));
    }
  }
  if (fin) {
    const colors = geometry.getAttribute("color");
    const membrane = new T.Color(look.finColor);
    const finStripe = new T.Color(look.discus ? "#278ba6" : look.stripeColor);
    const tailColor = new T.Color("#c3cfcd");
    const pigment = new T.Color();
    if (colors) for (let i = 0; i < colors.count; i++) {
      const ray = .2126 * colors.getX(i) + .7152 * colors.getY(i) + .0722 * colors.getZ(i);
      const edge = smooth(Math.max(-position.getX(i) - .42, Math.abs(position.getY(i)) - .07), 0, .19);
      const gray = .32 + .58 * ray + .10 * edge;
      if (look.discus) {
        const x = position.getX(i), y = position.getY(i);
        const tracing = band(Math.sin(Math.abs(y) * 167 + 2.5 * Math.sin(x * 13)), .24, .23);
        pigment.copy(membrane).lerp(finStripe, tracing * .85)
          .lerp(tailColor, 1 - smooth(x, -.43, -.401)).multiplyScalar(.55 + gray * .64);
        colors.setXYZ(i, pigment.r, pigment.g, pigment.b);
      } else colors.setXYZ(i, gray, gray, gray);
    }
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
