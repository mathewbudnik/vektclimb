"""Three icons (a rank, the weekly run, a crew) in each reading of "vector". Run: blender -b -P art/pilot_meanings.py"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import arc, ball, bar, circle, icon_reset, prism, rect, render, ring, sector  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', 'meanings')
T = 0.05  # thin diagram line


# 1. Weight: a body with mass.
def weight_rank():
    prism(rect(-0.75, -0.9, 0.75, -0.62), 'steel', depth=0.5, y0=-0.25)
    ball(0.62, 0, 0.0, 'gold')


def weight_run():
    for i, r in enumerate((0.1, 0.17, 0.26)):
        ball(r, -0.72 + i * 0.3, -0.72 + i * 0.4, 'plum')
    ball(0.42, 0.38, 0.42, 'indigo')


def weight_crew():
    prism([(-0.18, -0.9), (0.18, -0.9), (0, -0.5)], 'steel', depth=0.3, y0=-0.15)
    bar((-0.9, -0.36), (0.9, -0.52), 0.09, 'steel', depth=0.3, y0=-0.15)
    ball(0.4, 0.5, -0.07, 'indigo')
    ball(0.22, -0.72, -0.14, 'lilac')
    ball(0.22, -0.3, -0.19, 'lilac')


# 3. The line: the path up a wall.
def line_rank():
    prism([(-0.75, -0.9), (0.35, -0.9), (0.8, 0.9), (-0.3, 0.9)], 'plum', depth=0.16)
    pts = [(-0.35, -0.7), (0.1, -0.25), (-0.05, 0.2), (0.35, 0.62)]
    for a, b in zip(pts, pts[1:]):
        bar(a, b, 0.09, 'paper', depth=0.08, y0=-0.08)
    ball(0.15, 0.35, 0.62, 'gold', y=-0.1)


def line_run():
    pts = [(-0.85, -0.7), (-0.35, -0.7), (-0.1, -0.2), (0.3, -0.2), (0.55, 0.4)]
    for a, b in zip(pts, pts[1:]):
        bar(a, b, 0.13, 'indigo')
    ball(0.22, 0.6, 0.5, 'indigo', y=0.05)


def line_crew():
    for x in (-0.8, 0.0, 0.8):
        bar((x, -0.85), (0.1, 0.5), 0.1, 'lilac' if x else 'indigo')
    ball(0.24, 0.1, 0.55, 'indigo', y=0.05)


# 4. The heading: a bearing to fly.
def heading_rank():
    ring(0.82, 0.05, 0, 0, 'steel')
    for d in range(0, 360, 30):
        r0, a = (0.6 if d % 90 else 0.5), math.radians(d)
        bar((r0 * math.cos(a), r0 * math.sin(a)), (0.72 * math.cos(a), 0.72 * math.sin(a)), T, 'steel', depth=0.05)
    prism([(-0.14, -0.08), (0.14, 0.08), (0.36, 0.62)], 'gold', depth=0.12, y0=-0.1)
    prism([(-0.14, -0.08), (0.14, 0.08), (-0.2, -0.36)], 'steel', depth=0.12, y0=-0.1)


def heading_run():
    ring(0.82, 0.05, 0, 0, 'plum')
    prism(sector(0.7, 60, 150), 'indigo', depth=0.1)
    bar((0, 0), (0.7 * math.cos(math.radians(60)), 0.7 * math.sin(math.radians(60))), 0.07, 'paper', depth=0.06, y0=-0.06)


def heading_crew():
    for x, z, ink in ((0.15, 0.3, 'indigo'), (-0.5, -0.25, 'lilac'), (0.35, -0.5, 'lilac')):
        prism([(x - 0.32, z - 0.3), (x, z - 0.12), (x + 0.12, z - 0.42), (x + 0.3, z + 0.42)], ink, depth=0.14)


# 5. The spread: ink moving from tile to tile.
def tiles(ink_of):
    for r in range(3):
        for q in range(3):
            ink, d = ink_of(q, r)
            x, z = -0.87 + q * 0.6, -0.87 + r * 0.6
            prism(rect(x, z, x + 0.54, z + 0.54), ink, depth=d, y0=-d)


def spread_rank():
    tiles(lambda q, r: ('gold', 0.34) if (q, r) == (1, 1) else (('indigo', 0.2) if q == 1 or r == 1 else ('plum', 0.08)))


def spread_run():
    order = [(0, 0), (1, 0), (2, 0), (2, 1), (1, 1), (0, 1), (0, 2), (1, 2), (2, 2)]
    tiles(lambda q, r: ('indigo', 0.1 + order.index((q, r)) * 0.035) if order.index((q, r)) < 6 else ('plum', 0.06))


def spread_crew():
    tiles(lambda q, r: ('indigo', 0.22) if q + (r == 2) < 1 + (r > 0) else ('red', 0.22) if q > 1 or (q == 1 and r == 0) else ('paper', 0.3))


# 6. Points and handles: the drawing shows how it was made.
def node(x, z):
    prism(rect(x - 0.09, z - 0.09, x + 0.09, z + 0.09), 'paper', depth=0.08, y0=-0.16)


def handle(p, q):
    bar(p, q, T, 'paper', depth=0.04, y0=-0.12)
    ball(0.07, q[0], q[1], 'paper', y=-0.12)


def handles_rank():
    prism(arc(0.95, 0.42, 0, 90, -0.6, -0.7), 'gold', depth=0.16)
    node(0.35, -0.7), node(-0.6, 0.25)
    handle((0.35, -0.7), (0.35, -0.05)), handle((-0.6, 0.25), (0.1, 0.25))


def handles_run():
    prism(arc(0.5, 0.2, 180, 270, -0.1, 0.0), 'indigo', depth=0.14)
    prism(arc(0.5, 0.2, 0, 90, -0.1, -1.0), 'indigo', depth=0.14)
    for p in ((-0.6, 0.0), (-0.1, -0.5), (0.4, -1.0 + 0.0)):
        node(*p)
    handle((-0.1, -0.5), (0.45, -0.5)), handle((-0.6, 0.0), (-0.6, 0.6))


def handles_crew():
    pts = [(-0.7, -0.6), (0.7, -0.35), (-0.1, 0.7)]
    prism(pts, 'indigo', depth=0.14)
    for p in pts:
        node(*p)
    handle(pts[2], (0.5, 0.7))


# 7. A list of numbers: you, measured.
def radar(vals, ink, y0=0.0, depth=0.12):
    n = len(vals)
    prism([(v * math.cos(math.radians(90 + i * 360 / n)), v * math.sin(math.radians(90 + i * 360 / n))) for i, v in enumerate(vals)], ink, depth=depth, y0=y0)


def axes(n=5):
    for i in range(n):
        a = math.radians(90 + i * 360 / n)
        bar((0, 0), (0.92 * math.cos(a), 0.92 * math.sin(a)), T, 'steel', depth=0.04, y0=0.14)


def numbers_rank():
    axes()
    radar((0.9, 0.55, 0.75, 0.4, 0.8), 'gold')


def numbers_run():
    for i, h in enumerate((0.5, 0.0, 0.95, 0.7, 0.0, 1.3, 0.35)):
        x = -0.9 + i * 0.265
        prism(rect(x, -0.75, x + 0.2, -0.75 + max(h, 0.06)), 'indigo' if h else 'plum')


def numbers_crew():
    axes()
    radar((0.5, 0.9, 0.45, 0.85, 0.4), 'lilac', y0=0.06, depth=0.08)
    radar((0.9, 0.5, 0.8, 0.4, 0.75), 'indigo', y0=-0.06, depth=0.08)


# 8. Span and normal: the way a wall faces, the ground a crew covers.
def lean(deg, x, ink):
    a = math.radians(deg)
    top = (x + 1.3 * math.cos(a), -0.8 + 1.3 * math.sin(a))
    bar((x, -0.8), top, 0.16, ink, depth=0.5, y0=-0.25)
    return top


def normal_rank():
    top = lean(70, -0.2, 'plum')
    mid = (-0.2 + 0.65 * math.cos(math.radians(70)), -0.8 + 0.65 * math.sin(math.radians(70)))
    tip = (mid[0] + 0.62, mid[1] - 0.225)
    bar(mid, tip, 0.07, 'gold', depth=0.07, y0=-0.035)
    ball(0.13, tip[0], tip[1], 'gold')
    bar((-0.9, -0.84), (0.9, -0.84), T, 'steel', depth=0.5, y0=-0.25)


def normal_run():
    for deg, x, ink in ((100, -0.5, 'plum'), (80, -0.15, 'indigo'), (58, 0.2, 'lilac')):
        lean(deg, x, ink)
    bar((-0.9, -0.84), (0.95, -0.84), T, 'steel', depth=0.5, y0=-0.25)


def normal_crew():
    o, a, b = (-0.7, -0.75), (0.5, -0.5), (-0.25, 0.45)
    prism([o, a, (a[0] + b[0] - o[0], a[1] + b[1] - o[1]), b], 'plum', depth=0.06, y0=0.08)
    for p, ink in ((a, 'indigo'), (b, 'lilac')):
        bar(o, p, 0.09, ink)
        ball(0.14, p[0], p[1], ink)
    ball(0.1, o[0], o[1], 'paper')


# 9. The vector display: lit lines on a dark screen.
def wire(pts, ink='glow', closed=True, w=0.06):
    seq = list(zip(pts, pts[1:] + pts[:1])) if closed else list(zip(pts, pts[1:]))
    for a, b in seq:
        bar(a, b, w, ink, depth=0.04)
    for p in pts:
        ball(w * 0.9, p[0], p[1], ink, y=0.02)


def display_rank():
    wire([(0, 0.9), (0.7, 0.2), (0, -0.9), (-0.7, 0.2)])
    wire([(-0.7, 0.2), (-0.25, 0.42), (0.25, 0.42), (0.7, 0.2)], closed=False)
    wire([(-0.25, 0.42), (0, -0.9), (0.25, 0.42)], closed=False)


def display_run():
    wire([(-0.9, -0.6), (-0.4, -0.6), (-0.15, 0.0), (0.25, 0.0), (0.6, 0.7)], closed=False)
    ball(0.16, 0.6, 0.7, 'glow')


def display_crew():
    wire([(-0.7, -0.6), (0.7, -0.35), (-0.1, 0.7)])
    wire([(0.2, -0.75), (0.85, 0.3)], ink='glow_red', closed=False)


ALL = [weight_rank, weight_run, weight_crew, line_rank, line_run, line_crew, heading_rank, heading_run, heading_crew,
       spread_rank, spread_run, spread_crew, handles_rank, handles_run, handles_crew, numbers_rank, numbers_run, numbers_crew,
       normal_rank, normal_run, normal_crew, display_rank, display_run, display_crew]
only = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []
for make in ALL:
    if only and make.__name__ not in only:
        continue
    icon_reset(size=320, samples=64)
    make()
    render(os.path.join(OUT, make.__name__ + '.png'))
