"""VEKT's one shared Blender scene: camera, lights, inks and the four-piece shape kit.

Every game asset is rendered through this file so the set matches by construction.
Art direction: docs/superpowers/specs/2026-11-23-vekt-art-direction.md (slab, bar, disc, wedge; solid
fills; at most five pieces and two angles; off-centre; metal only for what was earned).
"""
import math

import bpy

# Riso inks from the art direction, plus the theme's aubergine for shade pieces.
INKS = {
    'indigo': '#6F00FF', 'lilac': '#C3A8FF', 'red': '#F15060', 'orange': '#FF6C2F', 'yellow': '#FFE800',
    'green': '#00A95C', 'pink': '#FF48B0', 'blue': '#0078BF', 'teal': '#00838A', 'paper': '#F4F3EE',
    'aubergine': '#171326', 'plum': '#3E2878',
    'white': '#FAFAF7', 'concrete': '#CFCBC2', 'ink': '#141414',
}
METALS = {'gold': '#E2B33C', 'silver': '#C9CCD6', 'bronze': '#B8703C', 'steel': '#5B5F6E'}
GLOWS = {'glow': '#C3A8FF', 'glow_red': '#FF6B7B'}


def _lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgba(hex_):
    h = hex_.lstrip('#')
    return (*(_lin(int(h[i:i + 2], 16)) for i in (0, 2, 4)), 1)


def mat(name):
    """A matte riso ink, or a brushed metal for the three podium names."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    if name in GLOWS:  # a lit line, for the vector-display look
        b.inputs['Base Color'].default_value = rgba(GLOWS[name])
        b.inputs['Emission Color'].default_value = rgba(GLOWS[name])
        b.inputs['Emission Strength'].default_value = 2.2
        return m
    metal = name in METALS
    b.inputs['Base Color'].default_value = rgba(METALS[name] if metal else INKS[name])
    b.inputs['Metallic'].default_value = 1.0 if metal else 0.0
    b.inputs['Roughness'].default_value = 0.28 if metal else 0.85
    return m


def _obj(name, verts, faces, ink, loc, rot_z, smooth=()):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for i in smooth:
        me.polygons[i].use_smooth = True
    me.materials.append(mat(ink))
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.rotation_euler[2] = math.radians(rot_z)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def slab(w, d, h, ink, loc=(0, 0, 0), rot_z=0):
    """A box sitting on z = loc.z, centred on loc in x and y. A bar is a long thin slab."""
    x, y = w / 2, d / 2
    v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return _obj('slab', v, f, ink, loc, rot_z)


def wedge(w, d, h, ink, loc=(0, 0, 0), rot_z=0):
    """A slab with a diagonal cut: full height at -x, falling to nothing at +x."""
    x, y = w / 2, d / 2
    v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, h), (-x, y, h)]
    f = [(0, 3, 2, 1), (0, 1, 4), (3, 5, 2), (0, 4, 5, 3), (1, 2, 5, 4)]
    return _obj('wedge', v, f, ink, loc, rot_z)


def disc(r, h, ink, loc=(0, 0, 0), n=96):
    ring = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    v = [(x, y, 0) for x, y in ring] + [(x, y, h) for x, y in ring]
    sides = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    f = sides + [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    return _obj('disc', v, f, ink, loc, 0, smooth=range(n))


def reset(size=512, samples=96, sun_soft=14, sun_tilt=24):
    """Empty the file and lay down the fixed camera, lights and render settings."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = size
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'

    # Fixed isometric camera: the same angle as the gym map.
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 4.6
    cam.rotation_euler = (math.radians(54.736), 0, math.radians(45))
    cam.location = (10, -10, 10.75)  # aims a little above the floor so tall pieces sit centred
    s.collection.objects.link(cam)
    s.camera = cam

    # One sun from the upper left gives each face its own tone; soft sky fills the shade.
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.angle = math.radians(sun_soft)
    sun.rotation_euler = (math.radians(sun_tilt), 0, math.radians(-20))  # high sun: short, soft shadows
    s.collection.objects.link(sun)
    w = bpy.data.worlds.new('sky')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (1, 1, 1, 1)
    bg.inputs['Strength'].default_value = 0.55
    s.world = w

    # A bright strip the camera cannot see, so metal has something to reflect (Proun 99's sheen).
    strip = slab(9, 1.2, 0.02, 'paper', loc=(-2, -5, 7))
    glow = bpy.data.materials.new('glow')
    glow.use_nodes = True
    em = glow.node_tree.nodes['Principled BSDF']
    em.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    em.inputs['Emission Strength'].default_value = 6
    strip.data.materials[0] = glow
    strip.visible_camera = False
    strip.visible_shadow = False

    # The floor shows only the shadow the pieces cast on it.
    floor = slab(40, 40, 0.01, 'paper', loc=(0, 0, -0.01))
    floor.is_shadow_catcher = True
    return s


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


# ---------- UI icons: flat pictograms with a shallow depth, seen almost front-on ----------

def prism(points, ink, depth=0.32, y0=0.0, smooth=False):
    """Extrude a flat outline (x, z points, counter-clockwise) back from y0. Smaller y0 sits nearer the camera."""
    n = len(points)
    v = [(x, y0, z) for x, z in points] + [(x, y0 + depth, z) for x, z in points]
    sides = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    f = sides + [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    return _obj('prism', v, f, ink, (0, 0, 0), 0, smooth=range(n) if smooth else ())


def circle(r, cx=0.0, cz=0.0, n=96, start=0.0, end=360.0):
    a0, a1 = math.radians(start), math.radians(end)
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cz + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + (end - start < 360))]


def rect(x0, z0, x1, z1):
    return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]


def stroke(a, b, c, w):
    """A bent bar through three points (the tick), as one outline with a sharp inner and outer corner."""
    def off(p, q, s):
        dx, dz = q[0] - p[0], q[1] - p[1]
        k = s * w / 2 / math.hypot(dx, dz)
        return (-dz * k, dx * k)

    def meet(s):
        (ox1, oz1), (ox2, oz2) = off(a, b, s), off(b, c, s)
        x1, z1, x2, z2 = a[0] + ox1, a[1] + oz1, b[0] + ox1, b[1] + oz1
        x3, z3, x4, z4 = b[0] + ox2, b[1] + oz2, c[0] + ox2, c[1] + oz2
        d = (x1 - x2) * (z3 - z4) - (z1 - z2) * (x3 - x4)
        t = ((x1 - x3) * (z3 - z4) - (z1 - z3) * (x3 - x4)) / d
        return (x1 + t * (x2 - x1), z1 + t * (z2 - z1))

    l1, l2, r1, r2 = off(a, b, 1), off(b, c, 1), off(a, b, -1), off(b, c, -1)
    return [(a[0] + r1[0], a[1] + r1[1]), meet(-1), (c[0] + r2[0], c[1] + r2[1]),
            (c[0] + l2[0], c[1] + l2[1]), meet(1), (a[0] + l1[0], a[1] + l1[1])]


def icon_reset(size=512, samples=96):
    """The icon camera: nearly front-on, turned just enough to show each piece's edge. No floor, no cast shadow."""
    from mathutils import Vector
    s = reset(size, samples)
    for ob in list(s.collection.objects):
        if ob.type == 'MESH':
            bpy.data.objects.remove(ob)
    yaw, pitch = math.radians(24), math.radians(16)
    d = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    s.camera.location = d * 12
    s.camera.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    s.camera.data.ortho_scale = 2.9
    sun = bpy.data.objects['sun']
    sun.data.angle = math.radians(3)
    sun.rotation_euler = (math.radians(72), 0, math.radians(-28))  # from the upper left, so the right edge falls dark
    return s


def ball(r, x, z, ink, y=0.0):
    """A sphere centred in the icon plane."""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=64, ring_count=32, location=(x, y, z))
    ob = bpy.context.object
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.materials.append(mat(ink))
    return ob


def ring(R, r, x, z, ink, y=0.0):
    """A ring facing the camera."""
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=96, minor_segments=16,
                                     location=(x, y, z), rotation=(math.radians(90), 0, 0))
    ob = bpy.context.object
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.materials.append(mat(ink))
    return ob


def bar(p0, p1, w, ink, depth=0.1, y0=0.0):
    """A straight bar between two points in the icon plane."""
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    k = w / 2 / math.hypot(dx, dz)
    ox, oz = -dz * k, dx * k
    pts = [(p0[0] - ox, p0[1] - oz), (p1[0] - ox, p1[1] - oz), (p1[0] + ox, p1[1] + oz), (p0[0] + ox, p0[1] + oz)]
    return prism(pts, ink, depth=depth, y0=y0)


def sector(r, a0, a1, cx=0.0, cz=0.0):
    return [(cx, cz)] + circle(r, cx, cz, n=48, start=a0, end=a1)


def arc(r, w, a0, a1, cx=0.0, cz=0.0):
    return circle(r + w / 2, cx, cz, n=48, start=a0, end=a1) + list(reversed(circle(r - w / 2, cx, cz, n=48, start=a0, end=a1)))
