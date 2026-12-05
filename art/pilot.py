"""The five pilot assets. Run: blender -b -P art/pilot.py   (renders to art/renders/pilot/)."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import disc, render, reset, slab, wedge  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', 'pilot')


def crest_bronze():
    """Division crest: a metal plinth, an indigo wall leaning off it, one disc. Angles 0 and 30."""
    slab(2.2, 1.5, 0.35, 'bronze', loc=(0.1, 0.1, 0))
    slab(0.5, 1.5, 1.7, 'bronze', loc=(-0.75, 0.1, 0.35))
    wedge(1.5, 0.9, 1.2, 'indigo', loc=(0.3, 0.25, 0.35))
    disc(0.36, 0.22, 'paper', loc=(0.75, -0.45, 0.35))


def tab_divisions():
    """Tab icon for Divisions: three rising steps. One angle."""
    slab(0.8, 1.4, 1.8, 'plum', loc=(-0.8, 0, 0))
    slab(0.8, 1.4, 1.2, 'indigo', loc=(0, 0, 0))
    slab(0.8, 1.4, 0.6, 'yellow', loc=(0.8, 0, 0))


def quest_tile():
    """Quest: a target to reach. A long bar runs to a disc on a low slab. Angles 0 and 15."""
    slab(2.4, 1.7, 0.25, 'orange', loc=(0, 0, 0))
    slab(2.0, 0.28, 0.28, 'aubergine', loc=(-0.25, -0.35, 0.25), rot_z=15)
    disc(0.48, 0.5, 'yellow', loc=(0.6, 0.35, 0.25))


def tick_badge():
    """The tick: a disc carrying a short and a long bar that meet. In this camera the two floor axes
    draw as the two strokes of a tick, so the bars stay square to the grid."""
    disc(1.35, 0.35, 'indigo')
    slab(0.7, 0.32, 0.2, 'paper', loc=(-0.3, -0.5, 0.35))
    slab(0.32, 1.6, 0.2, 'paper', loc=(0.21, 0.14, 0.35))


def empty_state():
    """Empty screen: a Proun group, weight to one corner. Angles 0 and 30."""
    slab(1.9, 0.5, 1.5, 'aubergine', loc=(-0.6, 0.7, 0))
    wedge(1.6, 0.9, 0.9, 'indigo', loc=(-0.3, -0.2, 0), rot_z=30)
    slab(2.6, 0.16, 0.16, 'red', loc=(0.5, -0.9, 0), rot_z=30)
    disc(0.3, 0.3, 'lilac', loc=(1.3, 0.5, 0))


for make in (crest_bronze, tab_divisions, quest_tile, tick_badge, empty_state):
    reset()
    make()
    render(os.path.join(OUT, make.__name__ + '.png'))
