"""Build the web sprite set from D:/codes/game_assets.

Outputs trimmed, transparent-padded lossless WebP files:
  web/assets/heroes/<slug>-idle.webp
  web/assets/heroes/<slug>-victory.webp
  web/assets/heroes/<slug>-thumb.webp
  web/assets/monsters/<slug>-idle.webp
  web/assets/monsters/<slug>-attack.webp
  web/assets/monsters/<slug>-hurt.webp
  web/assets/monsters/<slug>-roar.webp
  web/assets/monsters/<slug>-thumb.webp

Belial only ships in the hero folder, so monster poses fall back to the
matching hero artwork.
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from PIL import Image

HERO_SLUGS = [
    "zero",
    "seven",
    "mebius",
    "tiga-multi",
    "z",
    "x",
    "trigger",
    "decker",
    "blazar",
    "ultimate-zero",
    "zoffy",
    "taro",
]
MONSTER_SLUGS = [
    "baltan",
    "belial",
    "bemular",
    "blackking",
    "eleking",
    "golza",
    "gomora",
    "kingjoe",
    "redking",
    "twintail",
    "tyrant",
    "zetton",
]

HERO_POSES = {
    "idle": "01-idle",
    "victory": "08-victory",
}
MONSTER_POSES = {
    "idle": "01-idle",
    "attack": "02-attack",
    "hurt": "05-hurt",
    "roar": "03-roar",
}
HERO_FALLBACK_POSES = {
    "idle": "01-idle",
    "attack": "02-fight",
    "hurt": "07-guard",
    "roar": "04-beam",
}


def trim(im: Image.Image, pad: int = 8) -> Image.Image:
    im = im.convert("RGBA")
    alpha = im.getchannel("A")
    bbox = alpha.getbbox()
    if bbox:
        im = im.crop(bbox)
    canvas = Image.new("RGBA", (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
    canvas.paste(im, (pad, pad))
    return canvas


def save_webp(im: Image.Image, path: Path) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "WEBP", lossless=True, quality=100, method=6)
    return path.stat().st_size


def find_pose(root: Path, folder: str, slug: str, pose: str) -> Path | None:
    path = root / folder / f"{slug}-{pose}.png"
    return path if path.exists() else None


def make_thumb(im: Image.Image, height: int = 160) -> Image.Image:
    ratio = min(1.0, height / im.height)
    if ratio >= 1.0:
        return im
    size = (max(1, round(im.width * ratio)), max(1, round(im.height * ratio)))
    return im.resize(size, Image.LANCZOS)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", default=r"D:/codes/game_assets")
    parser.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "web" / "assets"))
    args = parser.parse_args()

    root = Path(args.source)
    out = Path(args.out)
    if not root.is_dir():
        print(f"source folder not found: {root}", file=sys.stderr)
        return 2

    total = 0
    files = 0

    for slug in HERO_SLUGS:
        idle_path = find_pose(root, "heroes", slug, HERO_POSES["idle"])
        if not idle_path:
            print(f"WARN missing hero idle: {slug}", file=sys.stderr)
            continue
        for pose, suffix in HERO_POSES.items():
            src = find_pose(root, "heroes", slug, suffix)
            if not src:
                print(f"WARN missing hero pose: {slug} {pose}", file=sys.stderr)
                continue
            im = trim(Image.open(src))
            total += save_webp(im, out / "heroes" / f"{slug}-{pose}.webp")
            files += 1
        idle = trim(Image.open(idle_path))
        total += save_webp(make_thumb(idle), out / "heroes" / f"{slug}-thumb.webp")
        files += 1

    for slug in MONSTER_SLUGS:
        for pose, suffix in MONSTER_POSES.items():
            src = find_pose(root, "monsters", slug, suffix)
            if not src:
                src = find_pose(root, "heroes", slug, HERO_FALLBACK_POSES[pose])
            if not src:
                print(f"WARN missing monster pose: {slug} {pose}", file=sys.stderr)
                continue
            im = trim(Image.open(src))
            total += save_webp(im, out / "monsters" / f"{slug}-{pose}.webp")
            files += 1
        idle_src = find_pose(root, "monsters", slug, MONSTER_POSES["idle"])
        if not idle_src:
            idle_src = find_pose(root, "heroes", slug, HERO_FALLBACK_POSES["idle"])
        if idle_src:
            idle = trim(Image.open(idle_src))
            total += save_webp(make_thumb(idle), out / "monsters" / f"{slug}-thumb.webp")
            files += 1

    print(f"OK: {files} webp files, {total / 1024:.1f} KiB total -> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
