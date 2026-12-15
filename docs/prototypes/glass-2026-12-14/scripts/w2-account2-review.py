# Pixel check for "no lit purple" on the poster controls (account2 review): the mean colour of a band inside each glass
# control, left of its label, against the same band of the mock-up's glass pill ("I have an account", halftone round 2,
# variant 1), and the poster just beside it. A lit control reads brighter or more saturated than the mock-up's.
#   python3 -I w2-account2-review.py <png folder with boxes.json>
import colorsys, json, sys
from pathlib import Path
from PIL import Image

ROOT = Path('/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-account2')
SRC = Path(sys.argv[1])


def stats(im, box):
    px = list(im.crop(box).get_flattened_data()) if hasattr(Image.Image, "get_flattened_data") else list(im.crop(box).getdata())
    r, g, b = (sum(p[i] for p in px) / len(px) for i in range(3))
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    return f'rgb({r:.0f},{g:.0f},{b:.0f}) hue {h * 360:.0f} sat {s:.2f} val {v:.2f}'


# The mock-up's phone, cropped and scaled as w2-account2-jpegs.py does (780 x 1688, the build's DPR 2 frame).
mock = Image.open(ROOT / 'docs/prototypes/halftone/round2/shots/photos-dark.jpg').convert('RGB')
s = mock.size[0] / 1484
phone = mock.crop((int(22 * s), int(68 * s), int(368 * s), int(818 * s))).resize((780, 1688), Image.LANCZOS)
print('mock-up  "I have an account" band', stats(phone, (46, 1560, 74, 1612)))
print('mock-up  poster beside it (left)    ', stats(phone, (18, 1560, 30, 1612)))

boxes = json.loads((SRC / 'boxes.json').read_text())
for shot, controls in boxes.items():
    im = Image.open(SRC / f'{shot}.png').convert('RGB')
    for name, bb in controls.items():
        x, y, w, h = (bb[k] * 2 for k in ('x', 'y', 'width', 'height'))
        band = (int(x + 8), int(y + h * 0.25), int(x + 8 + max(10, min(28, w * 0.1))), int(y + h * 0.75))
        print(f'{shot:18} {name:24}', stats(im, band))
        if x >= 20:  # the poster just left of the control: how far the glass lifts off what is behind it
            print(f'{shot:18} {"  beside it (left)":24}', stats(im, (int(x - 16), band[1], int(x - 4), band[3])))
