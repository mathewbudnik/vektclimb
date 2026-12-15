// Dumps the zone edges, counts and names from the lab mock-up and the real route at rest, to diff per id.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const b = await pw.chromium.launch();
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const out = {};
for (const [name, url] of [['lab', '/lab/halftone-map?v=r9&g=2'], ['real', '/?mapfirst=1']]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  if (name === 'real') {
    await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: sst }));
    await page.route('**/api/gyms/*/state', (r) => r.fulfill({ contentType: 'application/json', body: '{"layers":[],"asOf":1}' }));
    await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
  }
  await page.addInitScript(() => localStorage.setItem('vekt.gym', 'sst'));
  await page.goto('http://localhost:5299' + url);
  await new Promise((r) => setTimeout(r, 4500));
  out[name] = await page.evaluate(() => {
    const num = (s) => s.match(/-?\d+(\.\d+)?/g).map(Number);
    const edges = [...document.querySelectorAll('[data-zone-edge]')].map((e) => ({ id: e.getAttribute('data-zone-edge'), stroke: e.getAttribute('stroke'), w: e.getAttribute('stroke-width'), op: e.getAttribute('stroke-opacity'), d: e.getAttribute('d') }));
    const counts = [...document.querySelectorAll('[data-zone-tag], [data-zone-count]')].map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { id: e.getAttribute('data-zone-count'), t: e.textContent.trim(), x: +(r.x + r.width / 2).toFixed(1), y: +(r.y + r.height / 2).toFixed(1), fs: cs.fontSize, fw: cs.fontWeight, c: cs.color }; });
    const names = [...document.querySelectorAll('[data-wall-name], [data-structure], [data-label]')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), x: +(r.x + r.width / 2).toFixed(1), y: +(r.y + r.height / 2).toFixed(1), w: +r.width.toFixed(1), fs: getComputedStyle(e).fontSize, fw: getComputedStyle(e).fontWeight }; });
    const walls = [...document.querySelectorAll('[data-layer="base"] [data-walls] > [data-wall-id]')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-wall-id'), x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), fills: [...new Set([...e.querySelectorAll('polygon')].map((p) => p.getAttribute('fill')))].join('|') }; });
    const ctl = [...document.querySelectorAll('[data-control]')].map((e) => { const r = e.getBoundingClientRect(); return { c: e.getAttribute('data-control'), x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; });
    return { edges, counts, names, walls, ctl, bg: getComputedStyle(document.body).backgroundColor, rootbg: [...document.querySelectorAll('[data-halftone-map],[data-map-root]')].map((e) => getComputedStyle(e).backgroundColor) };
  });
  await ctx.close();
}
await b.close();
fs.writeFileSync('/private/tmp/claude-501/s/093841890009/scratchpad/mp/dom.json', JSON.stringify(out, null, 1));
const L = out.lab, R = out.real;
console.log('bg', L.bg, L.rootbg, '|', R.bg, R.rootbg);
console.log('walls lab/real', L.walls.length, R.walls.length);
const wl = new Map(L.walls.map((w) => [w.id, w]));
for (const w of R.walls) { const l = wl.get(w.id); if (!l) { console.log('wall missing in lab', w.id); continue; } const dd = Math.max(Math.abs(l.x - w.x), Math.abs(l.y - w.y), Math.abs(l.w - w.w), Math.abs(l.h - w.h)); if (dd > 0.3 || l.fills !== w.fills) console.log('WALL', w.id, JSON.stringify(l), JSON.stringify(w)); }
console.log('--- edges');
const le = new Map(); for (const e of L.edges) le.set(e.id, [...(le.get(e.id) ?? []), e]);
const re = new Map(); for (const e of R.edges) re.set(e.id, [...(re.get(e.id) ?? []), e]);
for (const id of new Set([...le.keys(), ...re.keys()])) { const a = le.get(id) ?? [], c = re.get(id) ?? []; const sa = a.map((e) => `${e.stroke}/${e.w}`).join(','), sc = c.map((e) => `${e.stroke}/${e.w}`).join(','); const same = a.length === c.length && a.every((e, i) => e.d === c[i].d); console.log(id, 'segs', a.length, c.length, same ? 'SAME d' : 'd differs', sa === sc ? '' : `style ${sa} vs ${sc}`); }
console.log('--- counts lab'); console.log(L.counts.map((c) => `${c.t}@${c.x},${c.y}`).join('  '));
console.log('--- counts real'); console.log(R.counts.map((c) => `${c.id}:${c.t}@${c.x},${c.y}`).join('  '));
console.log('count style lab', L.counts[0]?.fs, L.counts[0]?.fw, '| real', R.counts[0]?.fs, R.counts[0]?.fw);
console.log('--- names'); console.log(L.names.map((n) => `${n.t}@${n.x},${n.y} w${n.w}`).join('\n')); console.log('real'); console.log(R.names.map((n) => `${n.t}@${n.x},${n.y} w${n.w}`).join('\n'));
console.log('ctl', JSON.stringify(L.ctl), JSON.stringify(R.ctl));
