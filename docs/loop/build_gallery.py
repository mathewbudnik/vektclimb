# Builds docs/loop/index.html from log.md, shots/ and decide.md. Usage: python3 -I build_gallery.py <docs/loop dir>
import html, os, re, sys

root = sys.argv[1]
log = open(os.path.join(root, 'log.md')).read()
decide = open(os.path.join(root, 'decide.md')).read()
shots = sorted(f for f in os.listdir(os.path.join(root, 'shots')) if f.endswith('.jpg'))

rows = []
for line in log.splitlines():
    m = re.match(r'^\| (\d+b?) \| ([^|]+) \| ([^|]+) \| (.+) \| ([^|]+) \| ([^|]+) \|$', line)
    if m:
        rows.append(dict(n=m[1], t=m[2].strip(), item=m[3].strip(), change=m[4].strip(), commit=m[5].strip(), shots=m[6].strip()))

def md(s):
    s = html.escape(s)
    s = re.sub(r'`([^`]+)`', r'<code>\1</code>', s)
    return re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', s)

def shots_for(r):
    # Use exactly the shots each log row names (shots/<name or glob>), in the order written.
    import fnmatch
    picked = []
    for pat in re.findall(r'shots/([A-Za-z0-9_.*-]+)', r['shots']):
        for f in shots:
            if fnmatch.fnmatch(f, pat) and f not in picked:
                picked.append(f)
    left = r['shots'].split('→')[0] if '→' in r['shots'] else ''
    lefts = [f for pat in re.findall(r'shots/([A-Za-z0-9_.*-]+)', left) for f in shots if fnmatch.fnmatch(f, pat)]
    befores = [f for f in picked if 'before' in f or f in lefts]
    r['befores'] = befores
    return befores + [f for f in picked if f not in befores]

cards = []
for r in rows:
    imgs = shots_for(r)
    fig = ''.join(
        f'<figure><a href="shots/{f}"><img src="shots/{f}" alt="{html.escape(f)}" loading="lazy"></a>'
        f'<figcaption>{"Before" if f in r.get("befores", []) else "After" if "after" in f else "Check"} · {html.escape(f)}</figcaption></figure>'
        for f in imgs
    )
    commit = '' if r['commit'] in ('—', '-') else f'<span class="commit">{html.escape(r["commit"])}</span>'
    cards.append(
        f'<article><header><span class="lap">Lap {r["n"]}</span><span class="time">{html.escape(r["t"])} CT</span>{commit}</header>'
        f'<h3>{md(r["item"])}</h3><p>{md(r["change"])}</p>'
        + (f'<div class="shots">{fig}</div>' if fig else '')
        + '</article>'
    )

items = re.findall(r'^\s*(\d+)\. (\*\*.+)$', decide, re.M)
dec = ''.join(f'<li value="{n}">{md(t)}</li>' for n, t in items)
answers = decide.split('### Owner answers', 1)
ans = ''
if len(answers) > 1:
    ans = '<h3>Already answered</h3><ul>' + ''.join(
        f'<li>{md(l[2:])}</li>' for l in answers[1].splitlines() if l.startswith('- ')
    ) + '</ul>'

summary = ''
m = re.search(r'## Summary\n(.*?)(?=\nNewest at the bottom|\n\| #|\n## )', log, re.S)
if m:
    summary = ''.join(f'<p>{md(p.strip("- ").strip())}</p>' for p in m[1].strip().splitlines() if p.strip())

page = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Loop morning gallery</title>
<style>
:root{{--bg:#F4F3EE;--fg:#141414;--muted:#5d5d58;--hair:#d9d7cf;--card:#fff;--ink:#6F00FF}}
@media (prefers-color-scheme:dark){{:root{{--bg:#121214;--fg:#EDEDE8;--muted:#a3a39d;--hair:#2c2c30;--card:#1b1b1f;--ink:#a77bff}}}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 Chivo,system-ui,sans-serif}}
main{{max-width:1080px;margin:0 auto;padding:32px 16px 64px}}h1{{font-size:28px;margin:0 0 4px}}h2{{font-size:20px;margin:40px 0 12px}}
.sub{{color:var(--muted);margin:0 0 16px}}article{{background:var(--card);border:1px solid var(--hair);border-radius:12px;padding:16px;margin:0 0 16px}}
article header{{display:flex;gap:12px;align-items:baseline;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}}
.lap{{font-weight:700;color:var(--fg)}}.commit{{margin-left:auto;font-family:ui-monospace,monospace}}h3{{font-size:17px;margin:6px 0}}
article p{{margin:0;color:var(--fg)}}.shots{{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:12px}}
figure{{margin:0}}img{{width:100%;height:220px;object-fit:cover;object-position:top;border:1px solid var(--hair);border-radius:8px;display:block}}
figcaption{{font-size:12px;color:var(--muted);margin-top:4px;word-break:break-all}}code{{font-size:14px}}
ol li,ul li{{margin:0 0 10px}}a{{color:var(--ink)}}
</style></head><body><main>
<h1>Hardening loop, 2026-11-26</h1>
<p class="sub">Branch <code>loop/harden-2026-11-26</code>. Nothing pushed, merged or deployed. Local D1 only.</p>
{summary}
<h2>For you to decide</h2>
<ol>{dec}</ol>
{ans}
<h2>Every lap, with before and after</h2>
{"".join(cards)}
</main></body></html>'''
open(os.path.join(root, 'index.html'), 'w').write(page)
print(len(rows), 'laps,', len(items), 'decide items,', len(shots), 'shots')
