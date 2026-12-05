"""Contact sheet: every pilot render on the light and dark canvases, large and at icon size."""
import os, sys
from PIL import Image
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', sys.argv[1] if len(sys.argv) > 1 else 'pilot')
names = sorted(f[:-4] for f in os.listdir(d) if f.endswith('.png') and f != 'sheet.png')
W, pad = 240, 20
sheet = Image.new('RGB', (pad + len(names) * (W + pad), 2 * (W + 90 + pad) + pad))
for row, bg in enumerate(['#DDD4FF', '#171326']):
    y0 = pad + row * (W + 90 + pad)
    band = Image.new('RGB', (sheet.width, W + 90 + pad), bg)
    sheet.paste(band, (0, y0 - pad // 2))
    for i, n in enumerate(names):
        im = Image.open(os.path.join(d, n + '.png')).convert('RGBA')
        x = pad + i * (W + pad)
        big = im.resize((W, W), Image.LANCZOS)
        sheet.paste(big, (x, y0), big)
        for j, s in enumerate((64, 32, 24)):
            sm = im.resize((s, s), Image.LANCZOS)
            sheet.paste(sm, (x + 40 + j * 70, y0 + W + 10 + (64 - s) // 2), sm)
sheet.save(os.path.join(d, 'sheet.png'))
