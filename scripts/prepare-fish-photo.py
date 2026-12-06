"""Align a lateral fish photo and write its alpha mask and high-pass height map."""
import argparse
from collections import Counter, deque
import json
import math
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps, ImageStat

parser = argparse.ArgumentParser()
parser.add_argument("image", type=Path)
parser.add_argument("prefix", type=Path)
parser.add_argument("--guide")
args = parser.parse_args()
image = ImageOps.exif_transpose(Image.open(args.image)).convert("RGBA")
image.thumbnail((640, 480), Image.Resampling.LANCZOS)
w, h = image.size
guide = json.loads(args.guide) if args.guide else None
if guide:
    scale = lambda point: (point[0] * w / guide["width"], point[1] * h / guide["height"])
    mask = Image.new("L", image.size)
    ImageDraw.Draw(mask).polygon([scale(p) for p in guide["outline"]], fill=255)
    nose, tail = (scale(p) for p in guide["axis"])
else:
    # Flood only from the outside. Local gradients stop the flood at translucent fins.
    supplied_alpha = image.getchannel("A")
    if supplied_alpha.getextrema()[0] < 40:
        mask = supplied_alpha
    else:
        small = image.copy()
        small.thumbnail((360, 270), Image.Resampling.LANCZOS)
        sw, sh = small.size
        pixels = list(small.convert("RGB").getdata())
        borders = list(range(sw)) + list(range(sw*(sh-1), sw*sh))
        borders += [i*sw for i in range(sh)] + [i*sw+sw-1 for i in range(sh)]
        quantized = Counter(tuple((v//20)*20+10 for v in pixels[i]) for i in borders)
        palette = [p for p, count in quantized.most_common(7) if count >= len(borders)*.035]
        if not palette:
            raise SystemExit("Background has no reliable edge color")
        def color_gap(a, b):
            return sum((x-y)**2 for x,y in zip(a,b))
        palette_distance = [min(color_gap(pixel, p) for p in palette) for pixel in pixels]
        seen = bytearray(sw*sh)
        queue = deque(borders)
        for index in borders:
            seen[index] = 1
        while queue:
            i = queue.popleft()
            x, y = i % sw, i // sw
            for j in (i-1 if x else i, i+1 if x+1<sw else i,
                      i-sw if y else i, i+sw if y+1<sh else i):
                if seen[j] or palette_distance[j] > 56**2 or color_gap(pixels[i], pixels[j]) > 35**2:
                    continue
                seen[j] = 1
                queue.append(j)
        leftover = bytearray(1 if not value else 0 for value in seen)
        biggest = []
        for start in range(sw*sh):
            if not leftover[start]:
                continue
            leftover[start] = 0
            cluster = [start]
            for i in cluster:
                x, y = i % sw, i // sw
                for j in (i-1 if x else i, i+1 if x+1<sw else i,
                          i-sw if y else i, i+sw if y+1<sh else i):
                    if leftover[j]:
                        leftover[j] = 0
                        cluster.append(j)
            if len(cluster) > len(biggest):
                biggest = cluster
        mask_data = bytearray(sw*sh)
        for i in biggest:
            mask_data[i] = 255
        mask = Image.frombytes("L", (sw,sh), bytes(mask_data)).resize(image.size, Image.Resampling.LANCZOS)
    valid = mask.point(lambda p: 255 if p > 128 else 0)
    bounds = valid.getbbox()
    if not bounds:
        raise SystemExit("No isolated subject")
    x0,y0,x1,y1 = bounds
    aspect = (x1-x0) / max(1, y1-y0)
    fraction = ImageStat.Stat(valid).mean[0] / 255
    if not (1.2 < aspect < 6.8 and .055 < fraction < .63 and x1-x0 > w*.31
            and min(x0,y0,w-x1,h-y1) > min(w,h)*.025):
        raise SystemExit("Mask fails isolated lateral-subject checks")
    # Nose is usually taller than the tail root just inside the ends.
    def band_height(x):
        return sum(valid.getpixel((int(x), y)) > 0 for y in range(y0,y1))
    band = x1-x0
    left = sum(band_height(x0+band*t) for t in (.14,.21,.28))
    right = sum(band_height(x1-band*t) for t in (.14,.21,.28))
    nose_left = left >= right
    def center_at(x):
        rows = [y for y in range(y0,y1) if valid.getpixel((int(x),y))]
        return (rows[0]+rows[-1])/2 if rows else (y0+y1)/2
    head_x = x0+band*.085 if nose_left else x1-band*.085
    stem_x = x1-band*.23 if nose_left else x0+band*.23
    nose, tail = (head_x, center_at(head_x)), (stem_x, center_at(stem_x))
# Reproject onto a level nose-to-tail axis. Flipping at this stage preserves dorsal orientation.
angle = math.degrees(math.atan2(tail[1]-nose[1], tail[0]-nose[0]))
flip = abs(angle) > 90
if flip:
    angle = angle-180 if angle > 0 else angle+180
mask = mask.rotate(angle, Image.Resampling.BICUBIC, expand=True)
image = image.rotate(angle, Image.Resampling.BICUBIC, expand=True)
if flip:
    mask = ImageOps.mirror(mask)
    image = ImageOps.mirror(image)
bounds = mask.point(lambda p: 255 if p > 92 else 0).getbbox()
if not bounds:
    raise SystemExit("Empty mask after alignment")
mask = mask.crop(bounds).filter(ImageFilter.GaussianBlur(.9))
image = image.crop(bounds)
image.putalpha(mask)
image.thumbnail((512,256), Image.Resampling.LANCZOS)
args.prefix.parent.mkdir(parents=True, exist_ok=True)
image.save(args.prefix.with_suffix(".webp"), quality=88, method=5)
luminance = image.convert("L")
relief = ImageChops.subtract(luminance, luminance.filter(ImageFilter.GaussianBlur(2.3)), 1.35, 128)
relief = Image.composite(relief, Image.new("L", image.size, 128), image.getchannel("A"))
relief.save(args.prefix.with_name(args.prefix.name+"-height").with_suffix(".webp"), quality=87)
print(json.dumps({"width": image.width, "height": image.height}))
