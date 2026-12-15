# Joins labelled screenshots into one JPEG (under 400 KB): wk-compose.py out.jpg "label=path" ...  (panels left to right)
import sys
from PIL import Image, ImageDraw, ImageFont
out, *items = sys.argv[1:]
H = 1266
panels = []
for it in items:
    label, path = it.split('=', 1)
    im = Image.open(path).convert('RGB')
    w = round(im.width * H / im.height)
    panels.append((label, im.resize((w, H), Image.LANCZOS)))
GAP, BAR = 12, 54
W = sum(p.width for _, p in panels) + GAP * (len(panels) + 1)
sheet = Image.new('RGB', (W, H + BAR + GAP), (24, 24, 28))
d = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 30)
except Exception:
    font = ImageFont.load_default()
x = GAP
for label, p in panels:
    d.text((x + 6, 10), label, fill=(240, 240, 243), font=font)
    sheet.paste(p, (x, BAR))
    x += p.width + GAP
q = 80
while True:
    sheet.save(out, 'JPEG', quality=q, optimize=True)
    import os
    if os.path.getsize(out) < 390_000 or q <= 40: break
    q -= 8
print(out, sheet.size, os.path.getsize(out) // 1024, 'KB q', q)
