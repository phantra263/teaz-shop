"""Fetch reusable Commons fish photos and bake them into the bundled body UV layout."""
import argparse
from collections import defaultdict
from html import unescape
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urlencode, urlsplit
from urllib.request import Request, urlopen

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public/textures/fish"
API = "https://commons.wikimedia.org/w/api.php"
AGENT = os.environ.get("TEAZ_FISH_USER_AGENT", "TeaZ-FishTextures/1.0 (https://teaz-shop.store)")
VARIANTS = {
    "golden": "gold neon tetra", "longNeon": "longfin neon tetra", "whiteSkirt": "white skirt tetra",
    "blackHarlequin": "black harlequin rasbora", "goldenZebra": "golden zebrafish",
    "longZebra": "longfin zebrafish", "leopardDanio": "leopard danio", "greenTiger": "green tiger barb",
    "albinoTiger": "albino tiger barb", "albinoCherry": "albino cherry barb",
    "fullRed": "full red guppy", "fullBlack": "full black guppy", "moscowBlue": "moscow blue guppy",
    "moscowGreen": "moscow green guppy", "platinumGuppy": "platinum guppy", "albinoGuppy": "albino guppy",
    "redSnake": "red snakeskin guppy", "yellowSnake": "yellow snakeskin guppy", "koiGuppy": "koi guppy",
    "tuxedo": "blue tuxedo guppy", "tigerEndler": "tiger endler", "japanEndler": "japan blue endler",
    "goldenEndler": "gold tiger endler", "dalmatianMolly": "dalmatian molly", "blackMolly": "black molly",
    "dustMolly": "gold dust molly", "sailfin": "platinum sailfin molly", "wagtail": "red wagtail platy",
    "sunset": "sunset platy", "mickey": "mickey mouse platy", "bluePlaty": "blue platy",
    "redSword": "red swordtail", "greenSword": "green swordtail", "kohaku": "kohaku swordtail",
    "pineapple": "pineapple swordtail", "redBetta": "red halfmoon", "blueBetta": "blue halfmoon",
    "whiteBetta": "white halfmoon", "crownBetta": "black crowntail", "copper": "copper betta",
    "koiBetta": "koi plakat", "nemo": "nemo plakat", "galaxyBetta": "galaxy plakat",
    "dumbo": "dumbo betta", "mustard": "mustard gas", "powder": "powder blue gourami",
    "flameGourami": "flame dwarf gourami", "neonGourami": "neon dwarf gourami",
    "opaline": "opaline gourami", "goldGourami": "gold gourami", "koiAngel": "koi angelfish",
    "blackAngel": "black angelfish", "marbleAngel": "marble angelfish", "goldAngel": "gold angelfish",
    "platinumAngel": "platinum angelfish", "zebraAngel": "zebra angelfish", "blueAngel": "philippine blue",
    "electricRam": "electric blue ram", "goldRam": "gold ram", "blackRam": "black ram",
    "doubleRed": "double red", "orangeCockatoo": "orange flash", "agassizii": "fire red",
    "borellii": "opal",
}


# Inspected against the cutouts: multi-fish frames and historical illustrations.
REJECTED_FILES = {
    "danio rerio aquarium for science.jpg", "rasbora trilineata.jpg",
    "trichogaster chuna ford 79.jpg", "trichogaster lalius ford 79.jpg",
    "fishes of india. atlas. plate lxxix.jpg", "melanotaenia praecox.jpg", "marbled angelfish.jpg",
}


def rejected_file(title_or_url):
    title = unquote(title_or_url).rsplit("File:", 1)[-1]
    return title.replace("_", " ").casefold() in REJECTED_FILES


def text(value):
    return " ".join(unescape(re.sub(r"<[^>]*>", " ", value or "")).split())


def request(url, limit):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=18) as res:
                require_host(res.geturl(), {"commons.wikimedia.org", "upload.wikimedia.org", "thumb.wikimedia.org"})
                data = res.read(limit + 1)
                if len(data) > limit:
                    raise ValueError("Wikimedia response exceeds size limit")
                return data
        except HTTPError as error:
            if error.code not in (429, 503) or attempt == 2:
                raise
            delay = error.headers.get("Retry-After", "")
            time.sleep(min(15, int(delay)) if delay.isdigit() else 2 ** (attempt + 1))


def require_host(url, hosts):
    address = urlsplit(url)
    if address.scheme != "https" or address.netloc not in hosts:
        raise ValueError("Unexpected Wikimedia address")


def attribution(info):
    meta = {key: text(item.get("value")) for key, item in info.get("extmetadata", {}).items()}
    license_name = meta.get("LicenseShortName", "")
    license_url = meta.get("LicenseUrl", "").replace("http://", "https://", 1)
    if license_name.casefold() == "public domain":
        license_url = "https://creativecommons.org/publicdomain/mark/1.0/"
    elif re.fullmatch(r"CC0(?: 1.0)?", license_name, re.I):
        license_url = "https://creativecommons.org/publicdomain/zero/1.0/"
    else:
        match = re.fullmatch(r"CC (BY(?:-SA)?) ([1-4]\.\d)", license_name, re.I)
        expected = f"https://creativecommons.org/licenses/{match[1].lower()}/{match[2]}/" if match else ""
        if not expected or not license_url.startswith(expected):
            return None
    author = meta.get("Artist") or meta.get("Credit")
    if not author:
        return None
    return {"author": author, "license": license_name, "licenseUrl": license_url,
            "source": info["descriptionurl"]}


def search(scientific, variant):
    params = dict(action="query", format="json", formatversion=2, generator="search", gsrnamespace=6,
                  gsrlimit=18, gsrsearch=f'"{scientific}"' + (f' "{variant}"' if variant else ""),
                  prop="imageinfo", iiprop="url|size|mime|extmetadata", iiurlwidth=960,
                  iiextmetadatafilter="Artist|Credit|LicenseShortName|LicenseUrl|ImageDescription|ObjectName")
    payload = json.loads(request(API + "?" + urlencode(params), 2_000_000))
    if payload.get("error"):
        raise ValueError(payload["error"].get("info", "Commons search error"))
    candidates = []
    for page in payload.get("query", {}).get("pages", []):
        if rejected_file(page["title"]):
            continue
        info = next(iter(page.get("imageinfo", [])), {})
        if info.get("mime") not in ("image/jpeg", "image/png", "image/webp") or info.get("width", 0) < 500:
            continue
        credit = attribution(info)
        meta = info.get("extmetadata", {})
        description = text(page["title"] + " " + meta.get("ImageDescription", {}).get("value", "") +
                           " " + meta.get("ObjectName", {}).get("value", "")).casefold()
        if not credit or not re.search(r"\b" + re.escape(scientific.casefold()) + r"\b", description):
            continue
        if variant and variant.casefold() not in description:
            continue
        if re.search(r"illustration|diagram|distribution map|skeleton|preserved specimen|dorsal view|top.view|"
                     r"ventral view|head.on|fossil|drawing|shoal of|school of|group of|plate (?:\d|[ivxlcdm]+\b)", description):
            continue
        ratio = info["width"] / max(1, info["height"])
        score = 4 * (1.4 <= ratio <= 3.5) + 6 * bool(re.search(r"side.view|lateral|profile", description))
        score += 2 * bool(re.search(r"aquarium|tank", description)) + min(2, info["width"] / 1200)
        candidates.append((score, info, dict(credit, title=page["title"], alignment="automatic")))
    return sorted(candidates, key=lambda entry: -entry[0])


def bake_uv(cutout, destination):
    # The cutout is nose-left. Bundled GLB body charts run u=0 at the peduncle to u=1 at the nose.
    fish = ImageOps.mirror(cutout.convert("RGBA")).resize((512, 256), Image.Resampling.LANCZOS)
    pixels = fish.load()
    base = Image.new("RGBA", (512, 256))
    result = base.load()
    # Sample near the spine first, then follow the contiguous body mask up and down each column.
    # Trim the caudal span and the outer silhouette where a photo contains large unmodelled fins.
    last_center = 128
    for u in range(512):
        x = min(511, round(512 * (.22 + .77 * u / 511)))
        runs = []
        start = None
        for y in range(257):
            visible = y < 256 and pixels[x, y][3] > 124
            if visible and start is None:
                start = y
            if not visible and start is not None:
                runs.append((start, y - 1))
                start = None
        if not runs:
            continue
        lo, hi = max(runs, key=lambda span: span[1] - span[0] - .75 * abs(sum(span) / 2 - last_center))
        center = (lo + hi) * .5
        last_center = center
        if hi - lo < 5:
            continue
        for v in range(256):
            t = v / 255
            source_y = round(lo + (hi - lo) * (.105 + .79 * t))
            r, g, b, alpha = pixels[x, source_y]
            # Keep the native shader's flank and face shading at pinched UV boundaries.
            edge = min(1, t * 7, (1 - t) * 7, (1 - u / 511) * 11)
            result[u, v] = r, g, b, round(alpha * edge)
    if base.getchannel("A").point(lambda a: 255 if a > 125 else 0).histogram()[255] < 512 * 256 * .42:
        raise ValueError("Insufficient UV coverage")
    base.save(destination, optimize=True)


def save_json(path, data):
    with tempfile.TemporaryDirectory(dir=path.parent) as temp:
        staging = Path(temp) / path.name
        staging.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        staging.replace(path)


def bake_invertebrates(local_sources):
    """Bake reviewed lateral silhouettes without letting aquarium backgrounds enter the flank UV."""
    guides = json.loads((ROOT / "scripts/invertebrate-photo-guides.json").read_text(encoding="utf-8"))
    output = ROOT / "public/textures/invertebrates"
    output.mkdir(parents=True, exist_ok=True)
    credits = {}
    for index, (kind, guide) in enumerate(guides.items()):
        title = guide["title"].replace(" ", "_")
        digest = hashlib.md5(title.encode()).hexdigest()
        source_url = f"https://upload.wikimedia.org/wikipedia/commons/{digest[0]}/{digest[:2]}/{quote(title)}"
        if local_sources:
            with Image.open(local_sources / f"{index}.jpg") as original:
                image = original.convert("RGB")
        else:
            from io import BytesIO
            with Image.open(BytesIO(request(source_url, 8_000_000))) as original:
                image = original.convert("RGB")
        if image.width < 1000:
            raise ValueError(f"{kind}: source photo needs at least 1000 pixels across")
        width, height = guide["referenceSize"]
        mask = Image.new("L", image.size)
        ImageDraw.Draw(mask).polygon([(x * image.width / width, y * image.height / height)
                                     for x, y in guide["outline"]], fill=255)
        if guide["mirror"]:
            image, mask = ImageOps.mirror(image), ImageOps.mirror(mask)
        bounds = mask.getbbox()
        cutout = image.crop(bounds)
        opacity = mask.crop(bounds)
        cutout.putalpha(opacity.filter(ImageFilter.GaussianBlur(0.8)))
        cutout.thumbnail((1024, 512), Image.Resampling.LANCZOS)
        cutout.save(output / f"{kind}-cutout.webp", lossless=True)
        if kind != "zebra-nerite":
            # Sample the tail end of the lateral silhouette. Three.js samples the green channel.
            edge = opacity.crop((0, 0, max(2, round(opacity.width * .20)), opacity.height))
            edge = edge.crop(edge.getbbox()).resize((128, 128), Image.Resampling.LANCZOS)
            ImageOps.mirror(edge).save(output / f"{kind}-tail-alpha.webp", lossless=True)
        image = image.crop(bounds).resize((512, 256), Image.Resampling.LANCZOS)
        opacity = opacity.resize(image.size)
        flank = Image.new("RGB", image.size)
        for x in range(image.width):
            extent = opacity.crop((x, 0, x + 1, image.height)).getbbox()
            if not extent:
                column = flank.crop((max(0, x - 1), 0, max(0, x - 1) + 1, image.height))
            else:
                top, bottom = extent[1], extent[3]
                inset = min(5, (bottom - top - 1) // 3)
                column = image.crop((x, top + inset, x + 1, bottom - inset)).resize((1, 256), Image.Resampling.BICUBIC)
            flank.paste(column, (x, 0))
        flank.save(output / f"{kind}.webp", quality=94)
        gray = flank.convert("L")
        height_map = ImageChops.subtract(gray, gray.filter(ImageFilter.GaussianBlur(2.4)), scale=1.35, offset=128)
        height_map.save(output / f"{kind}-height.webp", lossless=True)
        credits[kind] = {"scientificName": guide["scientific"], "title": guide["title"],
                         "author": guide["author"], "source": "https://commons.wikimedia.org/wiki/File:" + quote(title),
                         "licenseUrl": "https://creativecommons.org/licenses/" + guide["license"] + "/",
                         "changes": "Lateral silhouette crop, mirrored where needed, flank UV reprojection and luminance relief"}
    save_json(output / "credits.json", credits)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("species", nargs="*", help="Optional catalog IDs. Default: all 120.")
    parser.add_argument("--cached-only", action="store_true", help="Bake already attributed cutouts without network access")
    parser.add_argument("--refresh", action="store_true", help="Retry entries with an existing UV map")
    parser.add_argument("--rembg", action="store_true", help="Use optional rembg segmentation for difficult backgrounds")
    parser.add_argument("--invertebrates", action="store_true", help="Bake reviewed Commons shrimp and nerite sources")
    parser.add_argument("--source-dir", type=Path, help="Use original Commons files 0.jpg through 5.jpg for invertebrate baking")
    args = parser.parse_args()
    if args.invertebrates:
        bake_invertebrates(args.source_dir)
        return
    if args.rembg and args.cached_only:
        parser.error("--rembg applies to newly downloaded photos")
    if args.rembg:
        try:
            from rembg import new_session, remove
        except ImportError:
            parser.error("--rembg requires pip install 'rembg[cpu]'")
        segmenter = new_session("u2netp")
    catalog = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/fish-catalog-data.mjs")], encoding="utf-8"))
    unknown = set(args.species) - set(catalog)
    if unknown:
        parser.error("Unknown catalog IDs: " + ", ".join(sorted(unknown)))
    manifest_path = OUTPUT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig")) if manifest_path.exists() else {}
    species_groups = defaultdict(list)
    for kind, profile in catalog.items():
        species_groups[profile["scientific"].split(" · ")[0]].append(kind)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    failures = 0
    for entry in manifest.values():
        if rejected_file(entry.get("title") or entry.get("source", "")):
            entry.pop("uv", None)
            entry.pop("uvLayout", None)
    save_json(manifest_path, manifest)
    for kind, profile in catalog.items():
        if args.species and kind not in args.species:
            continue
        if not args.refresh and manifest.get(kind, {}).get("uv") and (OUTPUT / f"{kind}.png").is_file():
            continue
        scientific = profile["scientific"].split(" · ")[0]
        entry = manifest.get(kind)
        try:
            with tempfile.TemporaryDirectory(dir=OUTPUT) as temp:
                folder = Path(temp)
                target = folder / (kind + ".png")
                if entry and not rejected_file(entry.get("title") or entry.get("source", "")) and (OUTPUT / entry["photo"]).is_file():
                    with Image.open(OUTPUT / entry["photo"]) as image:
                        bake_uv(image, target)
                    new_entry = dict(entry)
                elif args.cached_only:
                    continue
                else:
                    variant = VARIANTS.get(kind)
                    if species_groups[scientific][0] != kind and not variant:
                        print(f"{kind}: variant needs verified search terms", flush=True)
                        continue
                    if not re.fullmatch(r"[A-Z][a-z]+ [a-z-]+", scientific) or scientific.endswith(" spp"):
                        print(f"{kind}: catalog has no exact binomial", flush=True)
                        continue
                    new_entry = None
                    for _, info, credit in search(scientific, variant)[:5]:
                        try:
                            url = (info.get("thumburl") or info["url"]) if info.get("size", 0) > 1_600_000 else info["url"]
                            require_host(url or "", {"upload.wikimedia.org", "thumb.wikimedia.org"})
                            source = folder / "source"
                            photo_data = request(url, 8_000_000)
                            if args.rembg:
                                photo_data = remove(photo_data, session=segmenter)
                            source.write_bytes(photo_data)
                            cutout = folder / kind
                            result = subprocess.run([sys.executable, str(ROOT / "scripts/prepare-fish-photo.py"),
                                                     str(source), str(cutout)], capture_output=True, timeout=25)
                            if result.returncode:
                                continue
                            with Image.open(cutout.with_suffix(".webp")) as image:
                                bake_uv(image, target)
                            names = [f"{kind}.webp", f"{kind}-height.webp"]
                            for name in names:
                                (folder / name).replace(OUTPUT / name)
                            new_entry = dict(scientific=scientific, photo=names[0], relief=names[1],
                                             **json.loads(result.stdout), **credit)
                            break
                        except (ValueError, OSError, subprocess.TimeoutExpired) as error:
                            print(f"{kind}: skipped source ({error})", flush=True)
                    if not new_entry:
                        print(f"{kind}: no licensed photo passed segmentation", flush=True)
                        continue
                target.replace(OUTPUT / target.name)
                manifest[kind] = dict(new_entry, uv=target.name, uvLayout="teaz-body-v1")
                save_json(manifest_path, manifest)
                print(f"{kind}: baked {target.name}", flush=True)
        except (ValueError, OSError, KeyError) as error:
            failures += 1
            print(f"{kind}: {error}", flush=True)
            if isinstance(error, HTTPError) and error.code == 429:
                break
    credits = {kind: {key: entry[key] for key in ("scientific", "author", "source", "license", "licenseUrl")}
               | {"changes": "Background removed, aligned, cropped and baked to the TeaZ body UV layout.", "texture": entry["uv"]}
               for kind, entry in manifest.items() if entry.get("uv")}
    save_json(OUTPUT / "credits.json", credits)
    print(f"{len(credits)}/{len(catalog)} UV textures cached", flush=True)
    return int(failures > 0)


if __name__ == "__main__":
    raise SystemExit(main())
