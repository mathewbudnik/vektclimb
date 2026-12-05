"""One sheet: eight styles down, rank / run / crew across, on the dark and the light canvas."""
import os
from PIL import Image, ImageDraw, ImageFont
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', 'meanings')
rows = [('1 Weight', 'weight'), ('3 The line', 'line'), ('4 Heading', 'heading'), ('5 Spread', 'spread'),
        ('6 Points and handles', 'handles'), ('7 List of numbers', 'numbers'), ('8 Span and normal', 'normal'), ('9 Vector display', 'display')]
cols = ['rank', 'run', 'crew']
S, pad, lab, head = 150, 10, 190, 34
half = 3 * (S + pad) + pad
sheet = Image.new('RGB', (lab + 2 * half, head + len(rows) * (S + pad) + pad), '#0d0b16')
dr = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 17)
except OSError:
    font = ImageFont.load_default()
for h, (bg, fg) in enumerate((('#171326', '#F4F3EE'), ('#DDD4FF', '#171326'))):
    x0 = lab + h * half
    dr.rectangle([x0, 0, x0 + half, sheet.height], fill=bg)
    for c, name in enumerate(cols):
        dr.text((x0 + pad + c * (S + pad) + 52, 8), name.capitalize(), fill=fg, font=font)
    for r, (_, key) in enumerate(rows):
        for c, name in enumerate(cols):
            im = Image.open(os.path.join(d, f'{key}_{name}.png')).convert('RGBA').resize((S, S), Image.LANCZOS)
            sheet.paste(im, (x0 + pad + c * (S + pad), head + r * (S + pad)), im)
            sm = im.resize((28, 28), Image.LANCZOS)
            sheet.paste(sm, (x0 + pad + c * (S + pad) + S - 30, head + r * (S + pad) + S - 30), sm)
for r, (title, _) in enumerate(rows):
    dr.text((12, head + r * (S + pad) + S // 2 - 10), title, fill='#F4F3EE', font=font)
sheet.save(os.path.join(d, 'sheet.jpg'), quality=90)
