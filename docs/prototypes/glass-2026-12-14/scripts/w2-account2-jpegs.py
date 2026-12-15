# Turns w2-account2-capture.mjs's PNGs into the JPEGs in ../w2-account2/ (each under 400 KB), and puts the round 2
# mock-up's welcome (variant 1, first phone of docs/prototypes/halftone/round2/shots/photos-dark.jpg) left of the build's.
# python3 -I w2-account2-jpegs.py <png folder> [extra.jpg ...]   (extras are copied in as they are, re-saved under 400 KB)
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path('/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-account2')
SRC = Path(sys.argv[1])
OUT = ROOT / 'docs/prototypes/glass-2026-12-14/w2-account2'
OUT.mkdir(parents=True, exist_ok=True)
LIMIT = 400 * 1024


def save(im, name):
    path = OUT / f'{name}.jpg'
    for q in (86, 80, 74, 68, 60):
        im.save(path, 'JPEG', quality=q, optimize=True, progressive=True)
        if path.stat().st_size < LIMIT:
            break
    print(f'{name}.jpg {path.stat().st_size // 1024} KB')


def label(im, text):
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, im.size[0], 44), fill=(0, 0, 0))
    d.text((16, 9), text, fill=(255, 255, 255), font=ImageFont.load_default(size=24))
    return im


# The mock-up phone: displayed at 1484 px wide in the review, the file is 1674 px wide.
mock = Image.open(ROOT / 'docs/prototypes/halftone/round2/shots/photos-dark.jpg').convert('RGB')
s = mock.size[0] / 1484
phone = mock.crop((int(22 * s), int(68 * s), int(368 * s), int(818 * s)))
build = Image.open(SRC / 'welcome.png').convert('RGB')
phone = phone.resize(build.size, Image.LANCZOS)
pair = Image.new('RGB', (build.size[0] * 2 + 24, build.size[1] + 44), (0, 0, 0))
pair.paste(phone, (0, 44))
pair.paste(build, (build.size[0] + 24, 44))
label(pair, 'Left: halftone round 2, variant 1 (mock-up). Right: the build, /welcome, switch on.')
save(pair, 'welcome-vs-mockup')

for png in sorted(SRC.glob('*.png')):
    if png.stem.startswith('FAILED'):
        continue
    save(Image.open(png).convert('RGB'), png.stem)

for extra in sys.argv[2:]:
    save(Image.open(extra).convert('RGB'), Path(extra).stem)
