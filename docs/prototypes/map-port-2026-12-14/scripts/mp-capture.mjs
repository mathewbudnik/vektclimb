// Round 9 stills (Chromium with GPU raster: the software rasteriser leaves backdrop blur unblurred near surface edges). node htm8.mjs [names...]   BROWSER=webkit for WebKit, G=1|2|3 overrides the default strength.
import { createRequire } from 'node:module';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const require = createRequire(`${ROOT}/package.json`);
const pw = require(`${ROOT}/node_modules/playwright`);
const B = process.env.BROWSER === 'webkit' ? pw.webkit : pw.chromium;
const MODE = process.env.MODE ?? 'gpu';
const SHOTS = `/private/tmp/claude-501/s/093841890009/scratchpad/mp/${MODE}${process.env.TAG ?? ''}`;
import fs from 'node:fs'; fs.mkdirSync(SHOTS,{recursive:true});
const sfx = process.env.BROWSER === 'webkit' ? '-webkit' : '';
const REC = process.env.G ?? '2';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const want = process.argv.slice(2);
const pick = (n) => !want.length || want.some((w) => n.startsWith(w));
const b = await B.launch(MODE === 'gpu' ? { args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] } : {});
async function open(q = '', dpr = 2, v = 'r9') {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(`${q}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${q}: ${e}`));
  page.on('request', (r) => /\/api\//.test(new URL(r.url()).pathname) && errors.push(`${q}: api call ${r.url()}`));
  await page.goto(`http://localhost:5299/lab/halftone-map?v=${v}${q ? '&' + q : ''}`);
  await page.waitForSelector('[data-world-overlay]');
  await sleep(1800);
  return { ctx, page };
}
const centre = async (page, sel) => { const r = await page.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const tap = async (page, sel) => { const [x, y] = await centre(page, sel); await page.mouse.move(x, y); await page.mouse.down(); await sleep(60); await page.mouse.up(); };
const hold = async (page, sel) => { const [x, y] = await centre(page, sel); await page.mouse.move(x, y); await page.mouse.down(); await sleep(500); await page.mouse.up(); await sleep(800); };
const zoneIn = async (page, id = 'sst-w4509') => { await page.evaluate((id) => window.__htmWall(id), id); await sleep(2600); };
const aClimb = (page, wall, lim = 0.45) => page.evaluate(([wall, lim]) => {
  for (const el of document.querySelectorAll('[data-chip-wall]')) {
    if (wall && el.getAttribute('data-chip-wall') !== wall) continue;
    const r = el.querySelector('[data-mark]').getBoundingClientRect(); const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    if (x > 60 && x < innerWidth - 60 && y > 160 && y < innerHeight * lim && document.elementFromPoint(x, y)?.closest('[data-climb-id]') === el) return [x, y];
  }
  return null;
}, [wall, lim]);
// One wall per family, read from the app's own data module through Vite.
async function wallOf(page, structure) {
  return page.evaluate(async (s) => {
    const d = await import('/src/lab/halftone-map/data.ts');
    for (const [id, name] of d.STRUCTURE) if (name === s) return id;
    return null;
  }, structure);
}
const climbSheet = (structure) => async (page) => {
  const ids = await page.evaluate(async (s) => { const d = await import('/src/lab/halftone-map/data.ts'); return [...d.STRUCTURE].filter(([, n]) => n === s).map(([id]) => id); }, structure);
  for (const id of ids) {
    await zoneIn(page, id);
    const at = await aClimb(page, id) ?? await aClimb(page, id, 0.66);
    if (!at) continue;
    await page.mouse.click(...at); await sleep(1300);
    const acc = await page.evaluate(() => document.querySelector('[data-accent]')?.getAttribute('data-accent'));
    console.log('  ', structure, id, 'accent', acc);
    return;
  }
  console.log('  no climb for', structure);
};
const pan = async (page) => { await page.mouse.move(120, 200); await page.mouse.down(); await page.mouse.move(120, 350, { steps: 12 }); await page.mouse.up(); await sleep(1400); };
const panHeat = async (page) => { await page.mouse.move(200, 200); await page.mouse.down(); await page.mouse.move(130, 290, { steps: 12 }); await page.mouse.up(); await sleep(1400); };
const g = (n) => `g=${n}`;
const shots = {
  'r9-1-layers-menu': ['r9', g(REC), async (page) => hold(page, '[data-control="layers"]')],
  'r9-2a-zone-card': ['r9', `${g(REC)}&s=struct&name=Hummingbird&k=2`, async (page) => hold(page, '[data-wall-label="sst-w4487"]')],
  'r9-2b-climb-sheet': ['r9', g(REC), climbSheet('Comp Wall')],
  'r9-3a-rating-star': ['r9', `${g(REC)}&rate=a`, climbSheet('Comp Wall')],
  'r9-3c-rating-star-hummingbird': ['r9', `${g(REC)}&rate=a`, climbSheet('Hummingbird')],
  'r9-4-dock-heat': ['r9', `${g(REC)}&s=heat`, panHeat],
  'r8-1-layers-menu': ['r8', `${g(REC)}&s=heat`, async (page) => hold(page, '[data-control="layers"]')],
  'r8-2-gym-menu': ['r8', g(REC), async (page) => hold(page, '[data-control="gym"]')],
  'r8-3-you-menu': ['r8', g(REC), async (page) => hold(page, '[data-control="you"]')],
  'r8-4-climb-menu': ['r8', g(REC), async (page) => { await zoneIn(page); const at = await aClimb(page); await page.mouse.click(...at); await sleep(1100); await tap(page, '[data-r7-sheet] [data-control="more"]'); await sleep(800); }],
  'r8-5a-sheet-comp': ['r8', g(REC), climbSheet('Comp Wall')],
  'r8-5b-sheet-hummingbird': ['r8', g(REC), climbSheet('Hummingbird')],
  'r8-5c-sheet-pearl': ['r8', g(REC), async (page) => {
    await zoneIn(page, 'sst-w4510');
    await page.mouse.move(195, 760); await page.mouse.down(); await page.mouse.move(195, 640, { steps: 10 }); await page.mouse.up(); await sleep(1200);
    const at = await aClimb(page, 'sst-w4510', 0.46);
    console.log('   pearl at', at); if (at) { await page.mouse.click(...at); await sleep(1300); }
  }],
  'r8-7b-heat-g2': ['r8', `${g(2)}&s=heat`, panHeat],
  'r8-8-rest': ['r8', g(REC), async () => {}],
  'r8-9-zone-card': ['r8', g(REC), async (page) => hold(page, '[data-zone-hold="sst-w4509"]')],
  'r8-10-row-press': ['r8', g(REC), async (page) => { await hold(page, '[data-control="layers"]'); const [x, y] = await centre(page, '[data-menu-item="crew"]'); await page.mouse.move(x - 40, y); await page.mouse.down(); await sleep(120); return async () => page.mouse.up(); }],
};
for (const [name, [v, q, act]] of Object.entries(shots)) {
  if (!pick(name)) continue;
  const { ctx, page } = await open(q, 2, v);
  const after = await act(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  console.log(name, 'ok');
  if (after) await after();
  await ctx.close();
}
await b.close();
console.log(errors.length ? errors.join('\n') : 'console clean');
