// w2-map2 stills of the map-first map, with the geometry behind them, for wave 2's map renderer items:
//   rest            the whole gym at rest (item 5, and the floor of item 2)
//   thermal         Thermal on (item 3), fed the mock-up's own invented week of climbs (lab/halftone-map/data.ts WEEK),
//                   read from the dev server, so the heat stands where the mock-up's does
//   lab-thermal     the mock-up: /lab/halftone-map?v=r9&s=heat
//   zoom-<n>        each Silver Street structure after a tap on its name, then `close-<n>` one wheel zoom nearer (item 4)
//   lab-zoom-<n>    the mock-up after the same tap
//   arch-sheet      a mark tap on Arch: the climb sheet at half height over the map (item 6)
//   setter          the setter's map-first map (GymFloorMap, the same renderer with `bare`), and setter-off its plan map
//   off             the switch off (?mapfirst=0): the old map, unchanged
// Each still gets a JSON of what is drawn where (every wall face's points, wall tops, counts, names and marks on screen) and a
// line of checks: marks that overlap one another, a name or a count.
// 390x844 at DPR 2, Chromium with the GPU flags (brief.md). PNG for comparing (lossless), or JPEG for the proof folder.
// usage: node w2-map2-capture.mjs <out dir> [png|jpg] [shot names, comma separated]    needs `vite` (dev) of this worktree on 5405
import fs from 'node:fs';
import { BASE, ROOT, SST, context, launch, mock, openMap, sleep, json } from './w2-map2-lib.mjs';

const OUT = process.argv[2] ?? '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/w2-map2/base';
const FMT = process.argv[3] ?? 'png';
const ONLY = process.argv[4] ? new Set(process.argv[4].split(',')) : null;
fs.mkdirSync(OUT, { recursive: true });
const want = (n) => !ONLY || ONLY.has(n) || [...ONLY].some((o) => o.endsWith('*') && n.startsWith(o.slice(0, -1)));
const STRUCTURES = ['Arch', 'Wave Wall', 'Hummingbird', 'Pearl', 'Geo', 'Comp Wall'];
const slug = (s) => s.toLowerCase().replace(/\s+/g, '-');
const errors = [];
const lines = [];

const browser = await launch('chromium', { gpu: true });

/** The mock-up's week of climbs per climb, from the dev server's own module. */
async function weekOfMockup() {
  const ctx = await context(browser, { still: true });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/lab/preview/none`).catch(() => {});
  const week = await page.evaluate(async () => {
    const m = await import('/src/lab/halftone-map/data.ts');
    return Object.fromEntries(m.WEEK);
  });
  await ctx.close();
  return week;
}

/** What is drawn where, in CSS px of the viewport. */
const geometry = (page) =>
  page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return [+b.left.toFixed(1), +b.top.toFixed(1), +b.right.toFixed(1), +b.bottom.toFixed(1)]; };
    const stage = document.querySelector('[data-stage]')?.style.transform ?? '';
    const faces = [...document.querySelectorAll('[data-layer="base"] [data-walls] > [data-wall-id]')].map((g) => ({ id: g.getAttribute('data-wall-id'), polys: [...g.querySelectorAll('polygon, path')].map((p) => p.getAttribute('points') ?? p.getAttribute('d')) }));
    const tops = [...document.querySelectorAll('[data-layer="base"] [data-zone-edge]')].map((p) => ({ id: p.getAttribute('data-zone-edge'), part: p.getAttribute('data-part'), fill: p.getAttribute('fill'), stroke: p.getAttribute('stroke'), shape: p.getAttribute('points') ?? p.getAttribute('d') }));
    const counts = [...document.querySelectorAll('[data-zone-count]')].map((c) => ({ id: c.getAttribute('data-zone-count'), text: c.textContent, box: r(c) }));
    const rowCounts = [...document.querySelectorAll('[data-row-count]')].map((c) => ({ id: c.getAttribute('data-row-run'), text: c.textContent, box: r(c) }));
    const names = [...document.querySelectorAll('[data-wall-names] > div')].map((n) => ({ text: n.textContent, box: r(n) }));
    const marks = [...document.querySelectorAll('[data-climbs-left] [data-mark]')].map((m) => ({ wall: m.closest('[data-left-wall]')?.getAttribute('data-left-wall'), id: m.closest('[data-climb-id]')?.getAttribute('data-climb-id') ?? null, text: m.textContent, box: r(m), opacity: getComputedStyle(m.closest('[data-left-wall]')).opacity }));
    const floor = [...document.querySelectorAll('[data-layer="base"] [data-floor-plate], [data-layer="base"] [data-floor-lines], [data-layer="base"] [data-zone-lines], [data-layer="base"] [data-floor-screen], [data-layer="base"] [data-hybrid-floor]')].map((e) => e.tagName + [...e.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}]`).join(''));
    return { stage, faces, tops, counts, rowCounts, names, marks, floor, level: document.querySelector('[data-map-overlay]')?.getAttribute('data-map-overlay') ?? null, markSize: document.querySelector('[data-climbs-left]')?.getAttribute('data-mark-size') ?? null };
  });

const overlap = (a, b, room = 0) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) - room) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) - room);
function checks(g, size = [390, 844]) {
  const on = (b) => b[2] > 0 && b[0] < size[0] && b[3] > 0 && b[1] < size[1];
  const marks = g.marks.filter((m) => on(m.box) && m.opacity !== '0');
  let markMark = 0;
  const pairs = [];
  for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) if (overlap(marks[i].box, marks[j].box) > 0.5) { markMark += 1; pairs.push(`${marks[i].text}/${marks[j].text}`); }
  const markName = marks.filter((m) => g.names.some((n) => overlap(m.box, n.box) > 0.5)).length;
  const markCount = marks.filter((m) => g.rowCounts.some((c) => overlap(m.box, c.box) > 0.5)).length;
  const small = marks.filter((m) => m.box[3] - m.box[1] < 13).length;
  return { marks: marks.length, markSize: g.markSize, level: g.level, overlapping: markMark, pairs: pairs.slice(0, 8), onNames: markName, onCounts: markCount, under13px: small, rowCounts: g.rowCounts.length, names: g.names.map((n) => n.text) };
}

async function shot(page, name) {
  // HIDE_FLOOR=1: the hybrid floor out of the picture, to show everything over it is unchanged (item 2).
  if (process.env.HIDE_FLOOR) await page.addStyleTag({ content: '[data-hybrid-floor]{display:none!important}' }).then(() => sleep(100));
  const g = await geometry(page);
  fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(g, null, 1));
  const file = `${OUT}/${name}.${FMT}`;
  await page.screenshot({ path: file, ...(FMT === 'jpg' ? { type: 'jpeg', quality: 82 } : {}) });
  const c = checks(g);
  lines.push(`${name}: ${JSON.stringify(c)}`);
  console.log(`${name}: ${JSON.stringify(c)}`);
  return g;
}

const tapCentre = async (page, sel) => {
  const at = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel);
  if (!at) return false;
  await page.touchscreen.tap(...at);
  return true;
};

async function mapPage(path = '/?mapfirst=1', popularity = null) {
  const ctx = await context(browser, { still: true });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${path}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${path}: pageerror ${e}`));
  await mock(page, { popularity });
  await page.route('**/api/climbs/*', (r) => {
    const id = new URL(r.request().url()).pathname.split('/').pop();
    const c = SST.climbs.find((x) => x.id === id);
    const w = SST.walls.find((x) => x.id === c?.wallId);
    return json(r, { id, gymSlug: 'sst', wallId: c?.wallId ?? 'w1', wallName: w?.name ?? 'Arch', grade: c?.grade ?? 'V4', gradeNumeric: c?.gradeNumeric ?? 4, kind: 'boulder', holdColor: c?.holdColor ?? '#f5d90a', holdColor2: null, setDate: null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 0, recentSenders: [], youSent: false, youProject: false, live: true, rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null } });
  });
  await openMap(page, path);
  return { ctx, page };
}

const wantSome = (prefix) => !ONLY || [...ONLY].some((o) => o.startsWith(prefix));
if (want('rest') || wantSome('zoom-') || wantSome('close-') || want('arch-sheet')) {
  const { ctx, page } = await mapPage();
  if (want('rest')) await shot(page, 'rest');
  for (const s of STRUCTURES) {
    if (!want(`zoom-${slug(s)}`) && !want(`close-${slug(s)}`) && !(s === 'Arch' && want('arch-sheet'))) continue;
    await page.evaluate(() => document.querySelector('[data-control="back"]') && 0);
    if (await page.$('[data-control="back"]')) { await tapCentre(page, '[data-control="back"]'); await sleep(1600); }
    if (!(await tapCentre(page, `[data-zoom-structure="${s}"]`))) { lines.push(`zoom-${slug(s)}: no name to tap`); continue; }
    await sleep(1800);
    if (want(`zoom-${slug(s)}`)) await shot(page, `zoom-${slug(s)}`);
    if (s === 'Arch' && want('arch-sheet')) {
      const done = await tapCentre(page, '[data-left-climb]');
      await page.waitForSelector('[data-sheet="climb"]', { timeout: 5000 }).catch(() => {});
      await sleep(1500);
      if (done) await shot(page, 'arch-sheet');
      await page.keyboard.press('Escape');
      await sleep(900);
      if (!want(`close-${slug(s)}`)) continue;
      await tapCentre(page, `[data-zoom-structure="${s}"]`);
      await sleep(400);
      if (await page.$('[data-control="back"]')) { await tapCentre(page, '[data-control="back"]'); await sleep(1600); }
      await tapCentre(page, `[data-zoom-structure="${s}"]`);
      await sleep(1800);
    }
    if (want(`close-${slug(s)}`)) {
      // One wheel zoom about the middle of the structure's marks (or the screen): the owner's "when I'm zooming in".
      const c = await page.evaluate(() => {
        const ms = [...document.querySelectorAll('[data-climbs-left] [data-mark]')].map((m) => m.getBoundingClientRect()).filter((b) => b.top > 90 && b.bottom < innerHeight - 100);
        if (ms.length === 0) return [innerWidth / 2, innerHeight / 2];
        return [ms.reduce((n, b) => n + b.left + b.width / 2, 0) / ms.length, ms.reduce((n, b) => n + b.top + b.height / 2, 0) / ms.length];
      });
      await page.mouse.move(...c);
      for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, -120); await sleep(60); }
      await sleep(1500);
      await shot(page, `close-${slug(s)}`);
    }
  }
  await ctx.close();
}

if (want('thermal') || want('lab-thermal')) {
  const week = await weekOfMockup();
  if (want('thermal')) {
    const { ctx, page } = await mapPage('/?mapfirst=1', week);
    await page.click('[data-control="layers"]');
    await page.waitForSelector('[data-layers-menu]');
    await sleep(500);
    await page.locator('[data-layers-menu] [data-menu-row]').filter({ hasText: 'Thermal' }).click();
    await page.waitForSelector('[data-heat-canvas]');
    await sleep(1500);
    await shot(page, 'thermal');
    await ctx.close();
  }
  if (want('lab-thermal')) {
    const ctx = await context(browser, { still: true });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/lab/halftone-map?v=r9&s=heat`);
    await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
    await sleep(2500);
    await page.screenshot({ path: `${OUT}/lab-thermal.${FMT}`, ...(FMT === 'jpg' ? { type: 'jpeg', quality: 82 } : {}) });
    lines.push('lab-thermal: taken');
    await ctx.close();
  }
}

if (STRUCTURES.some((s) => want(`lab-zoom-${slug(s)}`))) {
  const ctx = await context(browser, { still: true });
  const page = await ctx.newPage();
  for (const s of STRUCTURES) {
    if (!want(`lab-zoom-${slug(s)}`)) continue;
    await page.goto(`${BASE}/lab/halftone-map?v=r9`);
    await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
    await sleep(2000);
    if (!(await tapCentre(page, `[data-structure="${s}"]`))) { lines.push(`lab-zoom-${slug(s)}: no name`); continue; }
    await sleep(1800);
    const marks = await page.evaluate(() => [...document.querySelectorAll('[data-marks] [data-mark]')].map((m) => { const b = m.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }));
    let n = 0;
    for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) if (overlap(marks[i], marks[j]) > 0.5) n += 1;
    lines.push(`lab-zoom-${slug(s)}: marks ${marks.length}, overlapping pairs ${n}`);
    await page.screenshot({ path: `${OUT}/lab-zoom-${slug(s)}.${FMT}`, ...(FMT === 'jpg' ? { type: 'jpeg', quality: 82 } : {}) });
  }
  await ctx.close();
}

if (want('setter')) {
  // The setter-a agent's mock (same swarm), its fixture paths pointed at this worktree, imported from a data: URL so no copy
  // is saved. `setter` is the map-first setter map (GymFloorMap, `bare`: the hybrid floor); `setter-off` the plan map.
  const src = fs.readFileSync(new URL('./setter-a-mock.mjs', import.meta.url), 'utf8').replace(/^const ROOT = .*$/m, `const ROOT = ${JSON.stringify(ROOT)};`);
  const { installSetterApi } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
  for (const [name, on] of [['setter', true], ['setter-off', false]]) {
    const ctx = await context(browser, { still: true });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${name}: ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${name}: pageerror ${e}`));
    await page.addInitScript((first) => {
      localStorage.setItem('vekt.gym', 'sst');
      localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
      if (first) localStorage.setItem('vekt.mapfirst', '1');
      else localStorage.removeItem('vekt.mapfirst');
    }, on);
    await installSetterApi(page, []);
    await page.goto(`${BASE}/setter/sst${on ? '' : '?mapfirst=0'}`);
    await page.waitForSelector(on ? '[data-setter-label]' : '[data-setter-map] svg[role="img"]', { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await sleep(1500);
    await shot(page, name);
    await ctx.close();
  }
}

if (want('off')) {
  const { ctx, page } = await mapPage('/?mapfirst=0');
  await shot(page, 'off');
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/checks.txt`, `${lines.join('\n')}\n${errors.length ? `errors:\n${errors.join('\n')}` : 'no console errors'}\n`);
console.log(errors.length ? errors : 'no console errors');
