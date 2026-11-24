"""Trace a flat, few-colour mark into a clean SVG of polygons.

Usage: python3 -I trace.py <sheet.jpg> <left|middle|right> <spec.json> <out.svg>
spec: {"inks": {"name": [hexInk, [sample hexes that map to it...]]}, "drop": [[cx, cy], ...], "order": ["ink names bottom->top"]}
"""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage

def hx(h):
    h = h.lstrip('#'); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], float)

def moore(mask):
    """Outer boundary of a single blob, as ordered (x, y) pixel-corner points."""
    ys, xs = np.nonzero(mask)
    start = (ys.min(), xs[ys == ys.min()].min())
    pad = np.pad(mask, 1)
    y, x = start[0] + 1, start[1] + 1
    dirs = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]
    pts = [(x - 1, y - 1)]
    b = 6  # came from the west
    cy, cx = y, x
    for _ in range(200000):
        found = False
        for i in range(8):
            d = (b + 1 + i) % 8
            ny, nx = cy + dirs[d][0], cx + dirs[d][1]
            if pad[ny, nx]:
                b = (d + 4) % 8
                cy, cx = ny, nx
                found = True
                break
        if not found:
            break
        if (cy, cx) == (y, x):
            break
        pts.append((cx - 1, cy - 1))
    return np.array(pts, float)

def dp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    ab = b - a
    n = np.hypot(*ab) or 1.0
    d = np.abs(ab[0] * (pts[:, 1] - a[1]) - ab[1] * (pts[:, 0] - a[0])) / n
    i = int(np.argmax(d))
    if d[i] > eps:
        return np.vstack([dp(pts[:i + 1], eps)[:-1], dp(pts[i:], eps)])
    return np.array([a, b])

def simplify_closed(pts, eps):
    # split at the point farthest from the first, simplify both halves
    far = int(np.argmax(np.hypot(*(pts - pts[0]).T)))
    a = dp(pts[:far + 1], eps)
    b = dp(np.vstack([pts[far:], pts[:1]]), eps)
    return np.vstack([a[:-1], b[:-1]])

def snap(pts, deg=4.0):
    pts = pts.copy()
    n = len(pts)
    for _ in range(3):
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]
            ang = np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0])) % 180
            if min(ang, 180 - ang) < deg:
                y = (a[1] + b[1]) / 2; pts[i][1] = pts[(i + 1) % n][1] = y
            elif abs(ang - 90) < deg:
                x = (a[0] + b[0]) / 2; pts[i][0] = pts[(i + 1) % n][0] = x
            elif abs(ang - 45) < deg or abs(ang - 135) < deg:
                d = b - a; L = (abs(d[0]) + abs(d[1])) / 2; m = (a + b) / 2
                sx, sy = np.sign(d[0]), np.sign(d[1])
                pts[i] = m - [sx * L / 2, sy * L / 2]; pts[(i + 1) % n] = m + [sx * L / 2, sy * L / 2]
    return pts

def main():
    sheet, which, spec_p, out = sys.argv[1:5]
    spec = json.load(open(spec_p))
    im = np.asarray(Image.open(sheet).convert('RGB'), float)
    h, w, _ = im.shape
    third = w // 3
    x0 = {'left': 0, 'middle': third, 'right': 2 * third}[which]
    im = im[:, x0:x0 + third]
    names = ['paper'] + list(spec['inks'])
    centres, owner = [hx('#FFFFFF')], [0]
    for i, (name, (ink, samples)) in enumerate(spec['inks'].items(), start=1):
        for s in [ink] + samples:
            centres.append(hx(s)); owner.append(i)
    centres = np.array(centres)
    dist = ((im[:, :, None, :] - centres[None, None]) ** 2).sum(-1)
    label = np.array(owner)[dist.argmin(-1)]
    drops = [tuple(p) for p in spec.get('drop', [])]
    polys = []
    for i, name in enumerate(names[1:], start=1):
        m = ndimage.binary_opening(label == i, iterations=2)
        if name != spec['order'][-1]:
            top = label == (names.index(spec['order'][-1]))
            m = m | (ndimage.binary_dilation(m, iterations=4) & ndimage.binary_dilation(top, iterations=1))  # tuck under the top layer only
        comps, n = ndimage.label(m)
        for c in range(1, n + 1):
            blob = comps == c
            area = blob.sum()
            if area < spec.get('min_area', 400):
                continue
            cy, cx = ndimage.center_of_mass(blob)
            if any(abs(cx - dx) < 40 and abs(cy - dy) < 40 for dx, dy in drops):
                print('dropped', name, int(cx), int(cy), area)
                continue
            filled = ndimage.binary_fill_holes(blob)
            pts = snap(simplify_closed(moore(filled), spec.get('eps', 3.5)))
            polys.append((spec['order'].index(name), name, spec['inks'][name][0], pts, int(cx), int(cy), int(area)))
    allpts = np.vstack([p[3] for p in polys])
    mnx, mny = allpts.min(0); mxx, mxy = allpts.max(0)
    side = max(mxx - mnx, mxy - mny) * 1.12
    ox = mnx - (side - (mxx - mnx)) / 2; oy = mny - (side - (mxy - mny)) / 2
    scale = 512 / side
    polys.sort(key=lambda p: p[0])
    out_lines = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">']
    for _, name, ink, pts, cx, cy, area in polys:
        q = (pts - [ox, oy]) * scale
        d = 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in q) + ' Z'
        out_lines.append(f'  <path data-piece="{name}" d="{d}" fill="{ink}"/>')
        print('piece', name, 'at', cx, cy, 'area', area, 'vertices', len(pts))
    out_lines.append('</svg>')
    open(out, 'w').write('\n'.join(out_lines) + '\n')

if __name__ == "__main__":
    main()
