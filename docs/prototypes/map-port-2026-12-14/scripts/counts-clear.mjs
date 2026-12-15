// Measures, at rest in each of the four turns, how clear each zone count is of the coloured wall tops (bands), of the other counts
// and of the wall names, in screen px. `node counts-clear.mjs` (PORT=5299). Clearance < 0 means they overlap.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5299';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const measure = () => {
  const rectOfText = (el) => { const r = document.createRange(); r.selectNodeContents(el); const q = r.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; };
  const counts = [...document.querySelectorAll('[data-zone-count]')].map((el) => {
    const t = [...el.childNodes].find((n) => n.nodeType === 3);
    const r = document.createRange(); r.selectNodeContents(t); const q = r.getBoundingClientRect();
    return { id: el.getAttribute('data-zone-count'), text: el.textContent, box: [q.left, q.top, q.right, q.bottom] };
  });
  const names = [...document.querySelectorAll('[data-wall-name],[data-structure]')].map((el) => ({ id: el.getAttribute('data-wall-name') ?? el.getAttribute('data-structure'), box: rectOfText(el) }));
  // Bands: each [data-zone-edge] shape as a list of segments (polygon outline or sampled path) and its half stroke in screen px.
  const bands = [...document.querySelectorAll('[data-zone-edge]')].map((el) => {
    const m = el.getScreenCTM();
    const pt = (x, y) => { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x, p.y]; };
    let pts = [];
    if (el.tagName === 'polygon') pts = [...el.points].map((p) => pt(p.x, p.y));
    else { const L = el.getTotalLength(); for (let s = 0; s <= L; s += 2) { const p = el.getPointAtLength(s); pts.push(pt(p.x, p.y)); } }
    const sw = parseFloat(el.getAttribute('stroke-width') ?? '0');
    return { id: el.getAttribute('data-zone-edge'), pts, closed: el.tagName === 'polygon' || el.hasAttribute('data-top-closed'), fill: el.tagName === 'polygon', half: sw / 2 };
  });
  const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const segDist = (p, a, b2) => { const L2 = (b2[0] - a[0]) ** 2 + (b2[1] - a[1]) ** 2; const f = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b2[0] - a[0]) + (p[1] - a[1]) * (b2[1] - a[1])) / L2)) : 0; return Math.hypot(p[0] - (a[0] + (b2[0] - a[0]) * f), p[1] - (a[1] + (b2[1] - a[1]) * f)); };
  // Clearance of a rect from a band: sample the rect's outline and interior; negative when any sample is inside the band.
  const samples = (bx) => { const out = []; const nx = Math.max(2, Math.ceil((bx[2] - bx[0]) / 2)), ny = Math.max(2, Math.ceil((bx[3] - bx[1]) / 2)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) out.push([bx[0] + ((bx[2] - bx[0]) * i) / nx, bx[1] + ((bx[3] - bx[1]) * j) / ny]); return out; };
  const clearFromBand = (bx, band) => {
    let best = Infinity;
    for (const p of samples(bx)) {
      let d = Infinity;
      const n = band.pts.length;
      for (let i = 0; i < (band.closed ? n : n - 1); i++) d = Math.min(d, segDist(p, band.pts[i], band.pts[(i + 1) % n]));
      d -= band.half;
      if (band.fill && inside(p, band.pts)) d = -Math.max(0.1, d + 2 * band.half);
      best = Math.min(best, d);
    }
    return best;
  };
  const gapBox = (a, c) => Math.max(c[0] - a[2], a[0] - c[2], c[1] - a[3], a[1] - c[3]); // > 0 when apart, <= 0 when they overlap on both axes
  const rows = counts.map((c, i) => {
    let band = Infinity, bandId = '';
    for (const bd of bands) { const d = clearFromBand(c.box, bd); if (d < band) [band, bandId] = [d, bd.id]; }
    let other = Infinity;
    counts.forEach((o, j) => { if (j !== i) other = Math.min(other, gapBox(c.box, o.box)); });
    let name = Infinity, nameId = '';
    for (const n of names) { const g = gapBox(c.box, n.box); if (g < name) [name, nameId] = [g, n.id]; }
    // Distance from the count to its own wall's band (should be small and even: next to its own wall).
    const own = bands.filter((bd) => bd.id === c.id).map((bd) => clearFromBand(c.box, bd));
    return { id: c.id, text: c.text, band: +band.toFixed(1), bandId, other: +other.toFixed(1), name: +name.toFixed(1), nameId, own: own.length ? +Math.min(...own).toFixed(1) : null };
  });
  return { n: counts.length, rows };
};
export async function run(label, { w = 390, h = 844 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  await page.addInitScript(() => { localStorage.setItem('vekt.gym', 'sst'); localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })); });
  await page.route('**/api/gyms/sst', (r) => json(r, sst));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/me?gym=*', (r) => json(r, { error: 'unauthorized' }, 401));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.goto(`http://localhost:${PORT}/?mapfirst=1`);
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
  await sleep(2000);
  const out = [];
  for (const turns of [0, 2, 4, 6]) {
    if (turns) { await page.locator('[data-map-viewport]').focus(); for (let i = 0; i < 2; i++) { await page.keyboard.press('ArrowLeft'); await sleep(900); } await sleep(1400); }
    const m = await page.evaluate(measure);
    out.push({ deg: turns * 45, ...m });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${label}-turn${turns * 45}.png` });
  }
  await ctx.close();
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const label = process.argv[2] ?? 'now';
  const res = await run(label);
  for (const t of res) {
    const bad = t.rows.filter((r) => r.band <= 0 || r.other <= 0 || r.name <= 0);
    console.log(`turn ${t.deg}: ${t.n} counts; overlapping a band ${t.rows.filter((r) => r.band <= 0).length}, another count ${t.rows.filter((r) => r.other <= 0).length}, a name ${t.rows.filter((r) => r.name <= 0).length}; min clearances band ${Math.min(...t.rows.map((r) => r.band))}, count ${Math.min(...t.rows.map((r) => r.other))}, name ${Math.min(...t.rows.map((r) => r.name))}; own-band gap ${Math.min(...t.rows.map((r) => r.own ?? 99))} to ${Math.max(...t.rows.map((r) => r.own ?? -99))}`);
    for (const r of bad) console.log('   ', JSON.stringify(r));
  }
  await b.close();
}
