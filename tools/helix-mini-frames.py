"""Convert Blender mini-helix PNG frames to 176x224 WebP.

Usage: python3 -I tools/helix-mini-frames.py <src_dir> <light|dark>
"""
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "apps/web/public/assets/helix-mini"


def main(src_dir, theme):
    dest = OUT / theme
    dest.mkdir(parents=True, exist_ok=True)
    for png in sorted(Path(src_dir).glob("*.png")):
        img = Image.open(png).convert("RGBA").resize((176, 224), Image.LANCZOS)
        img.save(dest / f"{png.stem}.webp", "WEBP", quality=75)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
