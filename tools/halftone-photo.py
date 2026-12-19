# Dev-only: prints a plain photo as 45° halftone dots, for apps/web/public/halftone/ (see its README for the recipe).
# Usage: python3 tools/halftone-photo.py IN.png OUT.jpg [--contrast 1] [--floor 0.2]     (needs Pillow and numpy)
import argparse

import numpy as np
from PIL import Image, ImageOps

INK, PAPER = '#1A0B3D', '#B42A78'  # aubergine dots on magenta: the app icon's own colours
CELL, WIDTH, SS = 7, 900, 3        # dot spacing and width in px; SS = samples per pixel side

p = argparse.ArgumentParser()
p.add_argument('src')
p.add_argument('out')
p.add_argument('--contrast', type=float, default=1)
p.add_argument('--floor', type=float, default=0.2, help='tones lighter than this stay clean paper')
a = p.parse_args()

photo = ImageOps.autocontrast(Image.open(a.src).convert('L'), cutoff=1)
photo = photo.resize((WIDTH, round(photo.height * WIDTH / photo.width)), Image.LANCZOS)
tone = np.clip((np.asarray(photo, float) / 255 - 0.5) * a.contrast + 0.5, 0, 1)
H = tone.shape[0]
y, x = np.mgrid[0:H * SS, 0:WIDTH * SS] / SS
c = 0.5 ** 0.5
u, v = (x + y) * c / CELL, (y - x) * c / CELL
iu, iv = np.floor(u) + 0.5, np.floor(v) + 0.5
cx, cy = (iu - iv) * c * CELL, (iu + iv) * c * CELL
dark = 1 - tone[np.clip(cy, 0, H - 1).astype(int), np.clip(cx, 0, WIDTH - 1).astype(int)]
r = 0.71 * np.sqrt(np.clip((dark - a.floor) / (1 - a.floor), 0, 1))  # a dot's area follows how dark its cell is
m = np.clip((r - np.hypot(u - iu, v - iv)) * CELL * SS + 0.5, 0, 1) * (r > 0.03)
m = m.reshape(H, SS, WIDTH, SS).mean((1, 3))[..., None]
rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float)
grain = np.random.default_rng(1).normal(0, 3, (H, WIDTH, 1))
out = rgb(PAPER) * (1 - m) + rgb(INK) * m + grain
Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(a.out, quality=82)
