// w2-map2 review (wave 2, map renderer): the checks the build's own stills did not cover, run the way a climber uses the map.
//   rest         the map-first map at rest; every zone count with the wall top it sits nearest (counts: does each read as its own?)
//   turns        the same after a 45° and a 90° turn (← →, the map focused)
//   pinch-<n>    from the whole gym, a real two-finger spread (CDP touch) about structure <n>: stills mid-pinch, at the lift,
//                and +100, +300, +600 and +1500 ms after it, with what is drawn (marks, row counts, zone counts, level)
//   off-game     the switch off (?mapfirst=0), the game on (the fixture's own gym)
//   off-nogame   the switch off, the game off (gym.game false: flat painted walls on the old floor)
//   hero         the switch off: the climb page's wall map (ClimbScreen's hero) for an Arch climb
//   loading-on / loading-off   the gym never answers: the loading screen, switch on / off
//   thermal-ops  Thermal on: at rest, after a pan, a pinch in to the marks, a 45° turn and Whole gym
//   arch-sheet   a mark tap on Arch: the climb sheet at half height over the map (the underside of Arch)
// PNG (lossless, for pixel compares). 390x844 at DPR 2, Chromium with the GPU flags (brief.md), API mocked (w2-map2-lib.mjs).
// usage: node w2-map2-review.mjs <out dir> <shot,shot,...>      needs a server of this worktree on PORT (5405)
import fs from 'node:fs';
import { BASE, SST, SST_TEXT, context, json, launch, mock, openMap, sleep } from './w2-map2-lib.mjs';

const OUT = process.argv[2];
const SHOTS = new Set((process.argv[3] ?? 'rest').split(','));
fs.mkdirSync(OUT, { recursive: true });
const lines = [];
const errors = [];
const say = (s) => { lines.push(s); console.log(s); };
const browser = await launch('chromium', { gpu: true });

async function page0(path, { gym = SST_TEXT, never = false, popularity = null } = {}) {
  const ctx = await context(browser, { still: true });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${path}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${path}: pageerror ${e}`));
  await mock(page, { popularity });
  if (never) await page.route('**/api/gyms/sst', () => {});
  else await page.route('**/api/gyms/sst', (r) => json(r, gym));
  await page.route('**/api/climbs/*', (r) => {
    const id = new URL(r.request().url()).pathname.split('/').pop();
    const c = SST.climbs.find((x) => x.id === id);
    const w = SST.walls.find((x) => x.id === c?.wallId);
    return json(r, { id, gymSlug: 'sst', wallId: c?.wallId ?? 'sst-w4497', wallName: w?.name ?? 'Arch', grade: c?.grade ?? 'V4', gradeNumeric: c?.gradeNumeric ?? 4, kind: 'boulder', holdColor: c?.holdColor ?? '#f5d90a', holdColor2: null, setDate: null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 0, recentSenders: [], youSent: false, youProject: false, live: true, rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null } });
  });
  return { ctx, page };
}
const shot = (page, name, clip) => page.screenshot({ path: `${OUT}/${name}.png`, ...(clip && { clip }) });

/** Every zone count on screen, the wall top nearest its middle, and how much nearer its own top is than any other. */
const countsRead = (page) =>
  page.evaluate(() => {
    const tops = new Map();
    for (const el of document.querySelectorAll('[data-layer="base"] [data-zone-edge]')) {
      const id = el.getAttribute('data-zone-edge');
      const m = el.getScreenCTM();
      if (!m) continue;
      const pts = [];
      // Along the outline (every edge, closed for a polygon), so a long edge counts at its nearest point, not its ends.
      const L = el.getTotalLength();
      for (let s = 0; s <= L; s += Math.max(0.5, L / 400)) pts.push(el.getPointAtLength(s).matrixTransform(m));
      tops.set(id, [...(tops.get(id) ?? []), ...pts.map((p) => [p.x, p.y])]);
    }
    const near = (pt, list) => Math.min(...list.map(([x, y]) => Math.hypot(x - pt[0], y - pt[1])));
    return [...document.querySelectorAll('[data-zone-count]')].map((c) => {
      const b = c.getBoundingClientRect();
      const at = [b.left + b.width / 2, b.top + b.height / 2];
      const own = c.getAttribute('data-zone-count');
      const d = [...tops].map(([id, pts]) => [id, near(at, pts)]).sort((a, b) => a[1] - b[1]);
      const mine = d.find(([id]) => id === own)?.[1] ?? null;
      const other = d.find(([id]) => id !== own) ?? null;
      return { wall: own, text: c.textContent, at: at.map((v) => Math.round(v)), own: mine && Math.round(mine), nearestOther: other && [other[0], Math.round(other[1])], reads: d[0]?.[0] === own ? 'own' : `other (${d[0]?.[0]})` };
    });
  });
const drawn = (page) =>
  page.evaluate(() => ({
    level: document.querySelector('[data-map-overlay]')?.getAttribute('data-map-overlay') ?? null,
    marks: document.querySelectorAll('[data-climbs-left] [data-mark]').length,
    rowCounts: document.querySelectorAll('[data-row-count]').length,
    zoneCounts: document.querySelectorAll('[data-zone-count]').length,
    names: document.querySelectorAll('[data-wall-names] > div').length,
    stage: document.querySelector('[data-stage]')?.style.transform ?? '',
  }));
const centreOf = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel);
const focusTurn = async (page, n) => {
  await page.evaluate(() => document.querySelector('[data-map-viewport]').focus());
  for (let i = 0; i < n; i++) { await page.keyboard.press('ArrowRight'); await sleep(700); }
  await sleep(900);
};

if (SHOTS.has('rest') || SHOTS.has('turns')) {
  const { ctx, page } = await page0('/?mapfirst=1');
  await openMap(page);
  const wallName = Object.fromEntries(SST.walls.map((w) => [w.id, w.name]));
  const label = (rows) => rows.map((r) => `${wallName[r.wall]} ${r.text}: own top ${r.own} px, nearest other ${r.nearestOther ? `${wallName[r.nearestOther[0]]} ${r.nearestOther[1]} px` : '-'}, reads ${r.reads.startsWith('other') ? `as ${wallName[r.reads.slice(7, -1)]}'s` : 'as its own'}`);
  if (SHOTS.has('rest')) {
    await shot(page, 'rest');
    const r = await countsRead(page);
    say(`rest: ${r.length} counts\n  ${label(r).join('\n  ')}`);
  }
  if (SHOTS.has('turns')) {
    for (const [n, deg] of [[1, 45], [1, 90]]) {
      await focusTurn(page, n);
      await shot(page, `turn-${deg}`);
      const r = await countsRead(page);
      say(`turn ${deg}°: ${r.length} counts\n  ${label(r).join('\n  ')}`);
    }
  }
  await ctx.close();
}

// Item 4 with real fingers: tap the structure's name, then a two-finger spread about its own chips (with none on screen, about
// the one of its walls nearest the middle of the screen),
// as a climber closes in. The same checks as w2-map2-grades.mjs's: chips on screen, pairs that overlap, chips under 13 px tall,
// chips on a name or on a count.
const REGION = { Arch: 'sst-r4488', 'Wave Wall': 'sst-r4490', Hummingbird: 'sst-r4487', Pearl: 'sst-r4503', Geo: 'sst-r4507', 'Comp Wall': 'sst-r4500' };
const look = (page, ids) =>
  page.evaluate((ids) => {
    const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    const on = (b) => b[2] > 0 && b[0] < innerWidth && b[3] > 90 && b[1] < innerHeight - 100;
    const vis = (el) => { for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).opacity === '0') return false; return true; };
    const marks = [...document.querySelectorAll('[data-climbs-left] [data-mark]')].filter(vis).map((m) => ({ t: m.textContent, b: box(m), wall: m.closest('[data-chip-wall]')?.getAttribute('data-chip-wall') })).filter((m) => on(m.b));
    const names = [...document.querySelectorAll('[data-wall-names] > div')].map(box).filter(on);
    const counts = [...document.querySelectorAll('[data-row-count], [data-zone-count]')].filter(vis).map(box).filter(on);
    const hit = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) > 0.5;
    const pairs = [];
    for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) if (hit(marks[i].b, marks[j].b)) pairs.push(`${marks[i].t}/${marks[j].t}`);
    // The spread is aimed at the structure's own marks, or with none on screen at the one of its walls nearest the middle of
    // the screen (the middle of all its walls can be bare floor: Comp Wall's).
    const walls = ids.map((id) => document.querySelector(`[data-layer="base"] [data-walls] > [data-wall-id="${id}"]`)).filter(Boolean).map(box);
    const mid = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const w0 = walls.map(mid).sort((a, b) => Math.hypot(a[0] - innerWidth / 2, a[1] - innerHeight / 2) - Math.hypot(b[0] - innerWidth / 2, b[1] - innerHeight / 2))[0] ?? [innerWidth / 2, innerHeight / 2];
    const own = marks.filter((m) => ids.includes(m.wall));
    return {
      level: document.querySelector('[data-map-overlay]')?.getAttribute('data-map-overlay') ?? null,
      own: marks.filter((m) => ids.includes(m.wall)).length,
      marks: marks.length,
      rowCounts: document.querySelectorAll('[data-row-count]').length,
      overlapping: pairs.length,
      pairs: pairs.slice(0, 6),
      under13px: marks.filter((m) => m.b[3] - m.b[1] < 13).length,
      onNames: marks.filter((m) => names.some((n) => hit(m.b, n))).length,
      onCounts: marks.filter((m) => counts.some((c) => hit(m.b, c))).length,
      centre: (own.length
        ? [own.reduce((n, m) => n + (m.b[0] + m.b[2]) / 2, 0) / own.length, own.reduce((n, m) => n + (m.b[1] + m.b[3]) / 2, 0) / own.length]
        : w0
      ).map((v, i) => Math.min(i ? 700 : 330, Math.max(i ? 160 : 60, v))),
    };
  }, ids);
for (const s of ['Arch', 'Wave Wall', 'Hummingbird', 'Pearl', 'Geo', 'Comp Wall']) {
  const key = `pinch-${s.toLowerCase().replace(/\s+/g, '-')}`;
  if (!SHOTS.has(key)) continue;
  const ids = SST.walls.filter((w) => w.regionId === REGION[s]).map((w) => w.id);
  const { ctx, page } = await page0('/?mapfirst=1');
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await openMap(page);
  const out = [];
  const name = await centreOf(page, `[data-zoom-structure="${s}"]`);
  await page.touchscreen.tap(...name);
  await sleep(1600);
  let m = await look(page, ids);
  out.push(`after a tap on the name ${JSON.stringify({ ...m, centre: undefined })}`);
  await shot(page, `${key}-0-tap`);
  for (const round of [1, 2]) {
    const [cx, cy] = m.centre;
    const touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: cx - d, y: cy - d / 3, id: 0 }, { x: cx + d, y: cy + d / 3, id: 1 }] });
    const steps = 20;
    await touch('touchStart', 30);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', 30 + (30 * i) / steps); await sleep(16); }
    if (round === 1) await shot(page, `${key}-${round}-held`);
    await touch('touchEnd', 0);
    const t0 = Date.now();
    out.push(`round ${round} at the lift ${JSON.stringify({ ...(await drawn(page)), stage: undefined })}`);
    for (const ms of [300, 1500]) {
      const wait = ms - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
      m = await look(page, ids);
      out.push(`round ${round} +${ms} ms ${JSON.stringify({ ...m, centre: undefined })}`);
      await shot(page, `${key}-${round}-${ms}`);
    }
  }
  say(`${key}:\n  ${out.join('\n  ')}`);
  await ctx.close();
}

if (SHOTS.has('off-game') || SHOTS.has('off-nogame')) {
  for (const [name, game] of [['off-game', true], ['off-nogame', false]]) {
    if (!SHOTS.has(name)) continue;
    const gym = JSON.stringify({ ...SST, gym: { ...SST.gym, game } });
    const { ctx, page } = await page0('/?mapfirst=0', { gym });
    await openMap(page, '/?mapfirst=0');
    await shot(page, name);
    // The page as drawn, for a byte compare: equal markup with a few pixels apart is the GPU's anti-aliasing, not a change.
    fs.writeFileSync(`${OUT}/${name}.html`, await page.evaluate(() => document.body.outerHTML));
    say(`${name}: ${JSON.stringify(await page.evaluate(() => ({ hybrid: document.querySelectorAll('[data-hybrid-floor]').length, flat: document.querySelectorAll('[data-flat-face]').length, platforms: document.querySelectorAll('[data-floor] > polygon[stroke]').length, strokes: [...new Set([...document.querySelectorAll('[data-floor] > polygon[stroke]')].map((p) => p.getAttribute('stroke')))] })))}`);
    await ctx.close();
  }
}

if (SHOTS.has('hero')) {
  const climb = SST.climbs.find((c) => c.wallId === 'sst-w4497' && c.grade);
  const { ctx, page } = await page0(`/climb/${climb.id}?mapfirst=0`);
  await page.goto(`${BASE}/climb/${climb.id}?mapfirst=0`);
  await page.waitForSelector('[data-climb-hero] [data-wall-id]', { timeout: 15000 });
  await sleep(2000);
  const b = await page.evaluate(() => { const r = document.querySelector('[data-climb-hero]').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  await shot(page, 'hero', b);
  fs.writeFileSync(`${OUT}/hero.html`, await page.evaluate(() => document.body.outerHTML));
  say(`hero (${climb.id}): ${JSON.stringify(await page.evaluate(() => ({ platforms: document.querySelectorAll('[data-climb-hero] [data-floor] > polygon[stroke]').length, strokes: [...new Set([...document.querySelectorAll('[data-climb-hero] [data-floor] > polygon[stroke]')].map((p) => p.getAttribute('stroke')))] })))}`);
  await ctx.close();
}

for (const [name, path] of [['loading-on', '/?mapfirst=1'], ['loading-off', '/?mapfirst=0']]) {
  if (!SHOTS.has(name)) continue;
  const { ctx, page } = await page0(path, { never: true });
  await page.goto(`${BASE}${path}`);
  await page.waitForSelector('[data-floor-only]', { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  await sleep(2600);
  await shot(page, name);
  say(`${name}: ${JSON.stringify(await page.evaluate(() => ({ hybrid: document.querySelectorAll('[data-floor-only] [data-hybrid-floor]').length, panel: (() => { const s = document.querySelector('section[aria-label="Gym"]'); if (!s) return null; const r = s.getBoundingClientRect(); return { top: Math.round(r.top), height: Math.round(r.height), cls: s.className.slice(0, 60), title: getComputedStyle(s.querySelector('h2')).fontWeight }; })(), still: document.querySelector('[data-still-loading]')?.textContent ?? null })))}`);
  await ctx.close();
}

if (SHOTS.has('thermal-ops')) {
  const week = Object.fromEntries(SST.climbs.filter((c) => c.grade).map((c, i) => [c.id, (i * 7) % 11]));
  const { ctx, page } = await page0('/?mapfirst=1', { popularity: week });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await openMap(page);
  await page.click('[data-control="layers"]');
  await page.waitForSelector('[data-layers-menu]');
  await sleep(400);
  await page.locator('[data-layers-menu] [data-menu-row]').filter({ hasText: 'Thermal' }).click();
  await page.waitForSelector('[data-heat-canvas]');
  await sleep(1200);
  const heat = () => page.evaluate(() => ({ canvas: document.querySelectorAll('[data-heat-canvas]').length, under: (() => { const c = document.querySelector('[data-heat-canvas]'); const w = document.querySelector('[data-layer="base"]'); if (!c || !w) return null; return !!(w.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); })() }));
  await shot(page, 'thermal-rest');
  const out = [`rest ${JSON.stringify(await heat())}`];
  const t = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p[0], y: p[1], id })) });
  await t('touchStart', [[200, 500]]);
  for (let i = 1; i <= 10; i++) { await t('touchMove', [[200 - 6 * i, 500 - 4 * i]]); await sleep(30); }
  await t('touchEnd', []);
  await sleep(1200);
  await shot(page, 'thermal-pan');
  out.push(`after a pan ${JSON.stringify(await heat())}`);
  await t('touchStart', [[180, 520], [220, 520]]);
  for (let i = 1; i <= 20; i++) { await t('touchMove', [[180 - 6 * i, 520], [220 + 6 * i, 520]]); await sleep(16); }
  await t('touchEnd', []);
  await sleep(1500);
  await shot(page, 'thermal-pinch');
  out.push(`after a pinch in ${JSON.stringify({ ...(await heat()), ...(await drawn(page)) })}`);
  await focusTurn(page, 1);
  await shot(page, 'thermal-turn');
  out.push(`after a 45° turn ${JSON.stringify(await heat())}`);
  const back = await centreOf(page, '[data-control="back"]');
  if (back) { await page.touchscreen.tap(...back); await sleep(1600); }
  await shot(page, 'thermal-home');
  out.push(`after Whole gym ${JSON.stringify({ ...(await heat()), ...(await drawn(page)) })}`);
  say(`thermal-ops:\n  ${out.join('\n  ')}`);
  await ctx.close();
}

if (SHOTS.has('arch-sheet')) {
  const { ctx, page } = await page0('/?mapfirst=1');
  await openMap(page);
  const at = await centreOf(page, '[data-zoom-structure="Arch"]');
  await page.touchscreen.tap(...at);
  await sleep(1800);
  const m = await centreOf(page, '[data-left-climb="V4"]') ?? await centreOf(page, '[data-left-climb]');
  await page.touchscreen.tap(...m);
  await page.waitForSelector('[data-sheet="climb"]', { timeout: 5000 }).catch(() => {});
  await sleep(1500);
  await shot(page, 'arch-sheet');
  say(`arch-sheet: ${JSON.stringify(await page.evaluate(() => ({ platforms: [...new Set([...document.querySelectorAll('[data-layer="base"] [data-floor] > polygon[stroke]')].map((p) => p.getAttribute('stroke')))] })))}`);
  await ctx.close();
}

await browser.close();
fs.appendFileSync(`${OUT}/review.txt`, `${lines.join('\n')}\n${errors.length ? `errors:\n${errors.join('\n')}` : 'no console errors'}\n`);
console.log(errors.length ? errors : 'no console errors');
