"""Cut grid sheets of flat icons into clean SVGs plus a pick page.

Usage: python3 -I batch.py <folder of sheets> <out folder> [rows cols]
Every pixel snaps to the nearest VEKT ink (or white). Each icon is found as a
cluster of ink in its own grid cell, traced to straight-edged polygons, black on top.
"""
import sys, os, glob, json, html
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trace import moore, simplify_closed, snap

INKS = {'#6F00FF': 'indigo', '#F15060': 'red', '#FF6C2F': 'run', '#FFE800': 'veks',
        '#00A95C': 'seal', '#FF48B0': 'steep', '#0078BF': 'crimp', '#00838A': 'slab',
        '#914E72': 'compression', '#407060': 'dyno', '#C9A227': 'gold',
        '#A8A9AD': 'silver', '#B0703C': 'bronze', '#000000': 'black'}
HEX = list(INKS)
def rgb(h): return [int(h[i:i + 2], 16) for i in (1, 3, 5)]
PAL = np.array([[255, 255, 255]] + [rgb(h) for h in HEX], float)

def hull(pts):
    pts = sorted(map(tuple, pts))
    def half(seq):
        h = []
        for q in seq:
            while len(h) >= 2 and (h[-1][0]-h[-2][0])*(q[1]-h[-2][1]) - (h[-1][1]-h[-2][1])*(q[0]-h[-2][0]) <= 0:
                h.pop()
            h.append(q)
        return h
    lo, up = half(pts), half(pts[::-1])
    return np.array(lo[:-1] + up[:-1], float)

def fit(blob, eps):
    """Return ('circle', cx, cy, r) or ('poly', pts): exact circles and rectangles where the blob is close to one."""
    ys, xs = np.nonzero(blob); A = float(len(xs))
    cx, cy = xs.mean() + .5, ys.mean() + .5
    edge = moore(blob)
    r = np.sqrt(A / np.pi)
    dist = np.hypot(edge[:, 0] + .5 - cx, edge[:, 1] + .5 - cy)
    if r > 6 and np.abs(dist - r).max() < max(2.5, .08 * r):
        return ('circle', cx, cy, r)
    h = hull(np.c_[xs, ys].astype(float) + .5)
    best = None
    for i in range(len(h)):
        e = h[(i + 1) % len(h)] - h[i]; a = np.arctan2(e[1], e[0])
        u = np.array([np.cos(a), np.sin(a)]); v = np.array([-u[1], u[0]])
        pu, pv = h @ u, h @ v
        area = (pu.max() - pu.min()) * (pv.max() - pv.min())
        if best is None or area < best[0]:
            best = (area, a, pu.min(), pu.max(), pv.min(), pv.max())
    area, a, u0, u1, v0, v1 = best
    if area > 0 and A / area > .95:
        deg = np.degrees(a); near = round(deg / 15) * 15
        if abs(deg - near) < 4:
            # rotate about the rect centre onto the nearest 15 degrees
            c_uv = ((u0 + u1) / 2, (v0 + v1) / 2)
            u = np.array([np.cos(a), np.sin(a)]); v = np.array([-u[1], u[0]])
            c = u * c_uv[0] + v * c_uv[1]; a = np.radians(near)
            L, W = u1 - u0, v1 - v0
        else:
            u = np.array([np.cos(a), np.sin(a)]); v = np.array([-u[1], u[0]])
            c = u * (u0 + u1) / 2 + v * (v0 + v1) / 2; L, W = u1 - u0, v1 - v0
        u = np.array([np.cos(a), np.sin(a)]); v = np.array([-u[1], u[0]])
        return ('poly', np.array([c - u*L/2 - v*W/2, c + u*L/2 - v*W/2, c + u*L/2 + v*W/2, c - u*L/2 + v*W/2]))
    return ('poly', snap(simplify_closed(edge, eps)))

def cell_svg(cell, eps=3.5, min_area=250):
    lab = ((cell[:, :, None, :] - PAL[None, None]) ** 2).sum(-1).argmin(-1)  # 0 = white
    black = 1 + HEX.index('#000000')
    pieces = []
    for k in np.unique(lab):
        if k == 0:
            continue
        m = ndimage.binary_opening(lab == k, iterations=2)
        if k != black:  # tuck coloured pieces under black so no white seams
            m = m | (ndimage.binary_dilation(m, iterations=4) & ndimage.binary_dilation(lab == black, iterations=1))
        comps, n = ndimage.label(m)
        for c in range(1, n + 1):
            blob = comps == c
            if blob.sum() < min_area:
                continue
            shape = fit(ndimage.binary_fill_holes(blob), eps)
            pieces.append((k == black, -blob.sum(), HEX[k - 1], shape))
    if not pieces:
        return None, 0
    def extent(sh):
        if sh[0] == 'circle':
            _, x, y, r = sh; return np.array([[x - r, y - r], [x + r, y + r]])
        return sh[1]
    allp = np.vstack([extent(p[3]) for p in pieces]); lo, hi = allp.min(0), allp.max(0)
    side = (hi - lo).max() * 1.12; off = lo - (side - (hi - lo)) / 2; sc = 512 / side
    pieces.sort(key=lambda p: (p[0], p[1]))
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">']
    for _, _, ink, sh in pieces:
        if sh[0] == 'circle':
            _, x, y, r = sh
            out.append(f'  <circle cx="{(x - off[0]) * sc:.1f}" cy="{(y - off[1]) * sc:.1f}" r="{r * sc:.1f}" fill="{ink}"/>')
            continue
        q = (sh[1] - off) * sc
        out.append(f'  <polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in q)}" fill="{ink}"/>')
    out.append('</svg>')
    return '\n'.join(out) + '\n', len(pieces)

def main():
    src, dst = sys.argv[1], sys.argv[2]
    rows, cols = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (3, 3)
    os.makedirs(dst, exist_ok=True)
    items = []
    for sheet in sorted(glob.glob(os.path.join(src, '*.png')) + glob.glob(os.path.join(src, '*.jp*g'))):
        base = os.path.splitext(os.path.basename(sheet))[0]
        im = np.asarray(Image.open(sheet).convert('RGB'), float)
        h, w, _ = im.shape
        for r in range(rows):
            for c in range(cols):
                cell = im[r * h // rows:(r + 1) * h // rows, c * w // cols:(c + 1) * w // cols]
                svg, n = cell_svg(cell)
                if not svg:
                    continue
                name = f'{base}-{r * cols + c + 1}'
                open(os.path.join(dst, name + '.svg'), 'w').write(svg)
                open(os.path.join(dst, name + '.dark.svg'), 'w').write(svg.replace('fill="#000000"', 'fill="#F4F3EE"'))
                items.append((name, n))
    write_pick_page(dst, items)
    print(len(items), 'icons ->', dst)

def write_pick_page(dst, items):
    cards = ''.join(
        f'<button class="card" data-name="{html.escape(n)}" aria-pressed="false">'
        f'<img class="lg" src="{html.escape(n)}.svg" alt=""><span class="row">'
        f'<img src="{html.escape(n)}.svg" width="24" height="24" alt="">'
        f'<span class="dk"><img src="{html.escape(n)}.dark.svg" width="24" height="24" alt=""></span>'
        f'<span class="pc">{k} pieces</span></span><span class="nm">{html.escape(n)}</span></button>'
        for n, k in items)
    page = f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Icon picks</title><style>
:root{{--paper:#F4F3EE;--ink:#14171A;--you:#6F00FF}}
body{{margin:0;background:var(--paper);color:var(--ink);font:14px/1.3 -apple-system,system-ui,sans-serif}}
header{{position:sticky;top:0;background:var(--paper);padding:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #0001}}
h1{{font-size:18px;margin:0;flex:1}}
#out{{font-weight:600}}
#copy{{font:inherit;padding:8px 14px;border-radius:999px;border:0;background:var(--you);color:#fff}}
main{{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;padding:16px}}
.card{{all:unset;cursor:pointer;background:#fff;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px;outline:3px solid transparent}}
.card:focus-visible{{outline-color:#0078BF}}
.card[aria-pressed=true]{{outline-color:var(--you)}}
.lg{{width:100%;aspect-ratio:1}}
.row{{display:flex;align-items:center;gap:8px}}
.dk{{background:var(--ink);padding:4px;border-radius:6px;display:flex}}
.nm{{font-weight:600;overflow-wrap:anywhere}} .pc{{color:#0008;font-size:12px;margin-left:auto}}
.card{{min-width:0}} body{{overflow-x:hidden}}
</style></head><body><header><h1>Pick the icons you like</h1><span id="out">None picked</span><button id="copy">Copy list</button></header>
<main>{cards}</main><script>
const out=document.getElementById('out');
function update(){{const p=[...document.querySelectorAll('.card[aria-pressed=true]')].map(c=>c.dataset.name);out.textContent=p.length?p.length+' picked: '+p.join(', '):'None picked';return p}}
document.querySelectorAll('.card').forEach(c=>c.addEventListener('click',()=>{{c.setAttribute('aria-pressed',c.getAttribute('aria-pressed')!=='true');update()}}));
document.getElementById('copy').addEventListener('click',async()=>{{const p=update();try{{await navigator.clipboard.writeText(p.join('\\n'));out.textContent+=' (copied)'}}catch(e){{}}}});
</script></body></html>'''
    open(os.path.join(dst, 'index.html'), 'w').write(page)

if __name__ == '__main__':
    main()
