"""Third look: app UI icons. Flat Swiss pictograms with a shallow depth. Run: blender -b -P art/pilot_icons.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import circle, icon_reset, prism, rect, render, stroke  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', 'icons')


def divisions():
    """Three rising bars; the tallest is cut on the diagonal."""
    prism(rect(-0.9, -0.85, -0.38, -0.25), 'indigo')
    prism(rect(-0.26, -0.85, 0.26, 0.2), 'indigo')
    prism([(0.38, -0.85), (0.9, -0.85), (0.9, 0.9), (0.38, 0.6)], 'indigo')


def crew():
    """Two climbers: a disc over a half disc, one set behind the other."""
    prism(circle(0.25, 0.42, 0.42), 'plum', y0=0.4, smooth=True)
    prism(circle(0.5, 0.42, -0.8, start=0, end=180), 'plum', y0=0.4, smooth=True)
    prism(circle(0.32, -0.25, 0.3), 'indigo', smooth=True)
    prism(circle(0.62, -0.25, -0.85, start=0, end=180), 'indigo', smooth=True)


def streak():
    """The weekly run: two wedges, one inside the other."""
    prism([(-0.6, -0.85), (0.6, -0.85), (0.2, 0.92)], 'orange', y0=0.2)
    prism([(-0.28, -0.85), (0.42, -0.85), (0.12, 0.0)], 'yellow', depth=0.2)


def quest():
    """A marker to reach: a mast and one wedge."""
    prism(rect(-0.62, -0.9, -0.42, 0.92), 'indigo')
    prism([(-0.42, 0.92), (-0.42, 0.02), (0.78, 0.47)], 'indigo', y0=0.06, depth=0.2)


def tick():
    """Done: a disc carrying a tick."""
    prism(circle(0.95), 'indigo', smooth=True)
    prism(stroke((-0.45, 0.02), (-0.12, -0.32), (0.48, 0.36), 0.22), 'paper', depth=0.12, y0=-0.12)


def bolt():
    """Veks: one bolt."""
    prism([(0.2, 0.95), (-0.6, -0.12), (-0.08, -0.12), (-0.22, -0.95), (0.6, 0.14), (0.08, 0.14)], 'yellow')


for make in (divisions, crew, streak, quest, tick, bolt):
    icon_reset()
    make()
    render(os.path.join(OUT, make.__name__ + '.png'))
