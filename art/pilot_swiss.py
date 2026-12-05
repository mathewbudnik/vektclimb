"""Second look: Swiss architectural model. Thin planes, white card and ink, one indigo plane per piece,
hard sun. Run: blender -b -P art/pilot_swiss.py   (renders to art/renders/swiss/)."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import disc, render, reset, slab, wedge  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', 'swiss')
T = 0.08  # every plane is the same thin card


def col(x, y, h, z=0):
    slab(0.06, 0.06, h, 'ink', loc=(x, y, z))


def crest_bronze():
    """Division crest: a metal wall on a plinth, with one indigo roof plane reaching out past it."""
    slab(2.3, 1.7, T, 'white', loc=(0, 0, 0))
    slab(0.1, 1.5, 2.0, 'bronze', loc=(-0.8, 0.05, T))
    slab(1.9, 0.9, T, 'indigo', loc=(0.0, 0.2, 1.35))
    col(0.85, -0.15, 1.35 - T, T)


def tab_divisions():
    """Divisions: floor plates stepping up, each set back from the last. The top plate is indigo."""
    for i, ink in enumerate(('white', 'white', 'white', 'indigo')):
        slab(2.2 - i * 0.5, 1.5, T, ink, loc=(-i * 0.25, 0, i * 0.55))
        if i:
            col(0.95 - i * 0.5, -0.65, 0.55 - T, (i - 1) * 0.55 + T)
            col(0.95 - i * 0.5, 0.65, 0.55 - T, (i - 1) * 0.55 + T)
            col(-1.0, 0.65, 0.55 - T, (i - 1) * 0.55 + T)
            col(-1.0, -0.65, 0.55 - T, (i - 1) * 0.55 + T)


def quest_tile():
    """Quest: a marker to reach. A thin mast with an indigo flag plane, at the end of an ink path."""
    slab(2.4, 1.6, T, 'white', loc=(0, 0, 0))
    slab(1.7, 0.1, 0.02, 'ink', loc=(-0.2, -0.3, T))
    col(0.7, -0.3, 1.9, T)
    wedge(0.9, 0.05, 0.55, 'indigo', loc=(1.18, -0.3, 1.4))


def tick_badge():
    """The tick: a thin white disc carrying an indigo tick."""
    disc(1.35, 0.1, 'white')
    slab(0.7, 0.24, T, 'indigo', loc=(-0.3, -0.5, 0.1))
    slab(0.24, 1.6, T, 'indigo', loc=(0.17, 0.18, 0.1))


def empty_state():
    """Empty screen: a small pavilion. Two walls slide past each other under one indigo roof."""
    slab(2.6, 1.9, T, 'white', loc=(0, 0, 0))
    slab(1.6, 0.08, 1.1, 'concrete', loc=(-0.3, 0.45, T))
    slab(0.08, 1.3, 1.1, 'ink', loc=(0.45, -0.15, T))
    slab(1.9, 1.3, T, 'indigo', loc=(0.25, 0.0, 1.1 + T))
    col(-0.55, -0.5, 1.1, T)
    slab(1.2, 0.07, 0.07, 'red', loc=(-0.6, -0.8, T))


for make in (crest_bronze, tab_divisions, quest_tile, tick_badge, empty_state):
    reset(sun_soft=2, sun_tilt=42)
    make()
    render(os.path.join(OUT, make.__name__ + '.png'))
