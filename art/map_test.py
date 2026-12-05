"""A look test: Silver Street's walls and pads rendered in Blender, at the map's own viewing angle.
Run: blender -b -P art/map_test.py -- <walls.json from D1> <sst-pads.json> <out.png> [light]"""
import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import rgba  # noqa: E402

walls_path, pads_path, out = sys.argv[sys.argv.index('--') + 1:][:3]
light = 'light' in sys.argv
E = math.radians(50)  # camera elevation; the scales below make this match the app's projection exactly
S = 0.01
HEIGHT = 40


def P(x, y, z=0.0):
    """Plan point (the map's units) to Blender, so that an orthographic camera at E reproduces
    the app's screen = (-(y-300) * 1.2247, (x-500) * 0.8768 - z)."""
    return (-(y - 300) * 1.2247 * S, -(x - 500) * 0.8768 / math.sin(E) * S, z / math.cos(E) * S)


def material(name, hex_, emit=0.0, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgba(hex_)
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = rgba(hex_)
        b.inputs['Emission Strength'].default_value = emit
    return m


def mix(a, b, t):
    pa, pb = [int(a[i:i + 2], 16) for i in (1, 3, 5)], [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(x + (y - x) * t):02X}' for x, y in zip(pa, pb))


def prism(poly, z0, z1, side, cap):
    n = len(poly)
    v = [P(x, y, z0) for x, y in poly] + [P(x, y, z1) for x, y in poly]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))]
    me = bpy.data.meshes.new('p')
    me.from_pydata(v, [], f)
    me.materials.append(side)
    me.materials.append(cap)
    me.polygons[n].material_index = 1
    ob = bpy.data.objects.new('p', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def ribbon(line, half=2.4):
    out_l, out_r = [], []
    for i, (x, y) in enumerate(line):
        a, b = line[max(i - 1, 0)], line[min(i + 1, len(line) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        k = half / (math.hypot(dx, dy) or 1)
        out_l.append((x - dy * k, y + dx * k))
        out_r.append((x + dy * k, y - dx * k))
    return out_l + out_r[::-1]


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = 160
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1100, 1400
sc.view_settings.view_transform = 'Standard'

BG = '#DDD4FF' if light else '#171326'
INKS = {'sst-r4487': '#6F00FF', 'sst-r4500': '#6F00FF', 'sst-r4488': '#FF48B0', 'sst-r4507': '#00A95C', 'sst-r4503': '#FF6C2F', 'sst-r4490': '#FF48B0'}

world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = rgba(BG)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9 if light else 0.55
sc.world = world

floor = prism([(-600, -900), (1600, -900), (1600, 1500), (-600, 1500)], -1, 0, material('floor', BG, rough=0.9), material('floor2', BG, rough=0.9))

pads = json.load(open(pads_path))
for rid, pad in pads.items():
    ink = INKS.get(rid, '#6F00FF')
    tone = mix(BG, ink, 0.3 if not light else 0.22)
    prism([tuple(p) for p in pad['outline']], 0, 3, material('lip' + rid, mix(BG, ink, 0.75), emit=0.6), material('pad' + rid, tone, rough=0.8))

rows = json.load(open(walls_path))[0]['results']
for r in rows:
    ink = INKS.get(r['region_id'], '#6F00FF')
    side = material('s' + r['id'], ink, emit=0.35 if not light else 0.1, rough=0.45)
    cap = material('c' + r['id'], mix(ink, '#F4F3EE', 0.78), emit=0.25 if not light else 0.0)
    parts = json.loads(r['parts_json']) if r['parts_json'] else [{'kind': 'block', 'poly': json.loads(r['polyline_json'])}]
    for part in parts:
        poly = part['poly'] if part['kind'] == 'block' else ribbon(part['line'])
        prism([tuple(p) for p in poly], 3, 3 + HEIGHT, side, cap)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
cx, cy = (109.7 + 913.1) / 2, (73 + 583.9) / 2
tx, ty, _ = P(cx, cy)
d = 30
cam.location = (tx, ty - d * math.cos(E), d * math.sin(E) + 0.2)
cam.rotation_euler = (math.radians(90) - E, 0, 0)
cam.data.ortho_scale = 9.6
sc.collection.objects.link(cam)
sc.camera = cam

sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 2.6 if not light else 3.0
sun.data.angle = math.radians(8)
sun.rotation_euler = (math.radians(52), 0, math.radians(35))
sc.collection.objects.link(sun)

sc.render.filepath = out
bpy.ops.render.render(write_still=True)
