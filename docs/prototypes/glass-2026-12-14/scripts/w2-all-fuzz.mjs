// Integrator, wave 2 (claude/glass-w2-all): map2's w2-map2-fuzz.mjs run against the merged build, with three changes.
// 1. The verdict no longer trusts the HUD alone. shell2's HUD backstop (screens/Map.tsx HUD_BACKSTOP_MS, 1.5 s) brings the
//    dock and gym pill back 1.5 s after the last input whatever the camera thinks, and the health check reads the HUD
//    after 1.5 s, so a camera still holding a lifted finger could pass. Each health pan (36 px each way, as before) must
//    now also move the walls like a one-finger pan (60 to 160 px; a stuck finger turns it into a pinch: 21-35 or 62-165 px
//    with the scale changing, freeze-proof.txt) and leave the walls' scale alone (width change <= 1 px). DEAD on either.
// 2. Backstop log: each time the HUD turns calm, how long after the last touch, press, wheel or key it did. A calm 1.45 s
//    or more after the last input is the backstop's (a camera settles within about 1 s); they are counted and listed.
// 3. Sheets mode: the You sheet's rows are Projects and Feed (wave 2 removed Profile: /profile is the You sheet itself).
// 4. A dock stepped away while a log bar shows (a hold op's flick logged a climb) is by design (shell2), not a freeze; the
//    health check records the bar and the dock's data-dock-away.
// ROOT is this worktree; PORT 5320. The rest of this header is map2's.
// wave 2 (map2): glass-all's all-fuzz.mjs, copied with ROOT and PORT changed and four changes for the missed-lift freeze:
// A. Every touch gets a NEW pointer id, as on a phone. all-fuzz reused ids 1 and 2, so the next op's touch replaced a finger
//    the map was stuck on and a missed lift only showed when it happened just before a check.
// B. isPrimary is true only for a touch that goes down while no other harness touch is down (all-fuzz: id === 1).
// C. LIFT_TO (env): where a touch's lift goes once the element it went down on has been removed. `under` (default, as
//    all-fuzz): what is under the point (the Pointer Events rule). `removed`: the removed element itself (an engine that
//    keeps a touch's first target; the event then reaches no listener in the page but that element's own).
// D. Diagnosis: each time an element a held touch went down on is removed, what replaced it is logged under its op (the
//    whole mark layer gone, its row turned into a count, the mark turned into a sent mark, or the mark moved), with the
//    zoom level, the path and the sheets up. The health check's own pan uses a new id too.
// The rest of this header is all-fuzz's.
// The map-port freeze guard (map-port-2026-12-14/scripts/wk-fuzz.mjs), run against the integrated glass build, with two
// changes and one addition.
// Change 1: with the shell merged, a tap on a climb mark opens its glass sheet, and the old health check counts a sheet
// over the map as a frozen map (dock hidden, centre of the screen not on the map). So before each health check this
// one notes what is up (a glass sheet, the zone card), checks the map under it is live (no `inert`, the HUD mounted),
// closes it with Escape, then runs the old check unchanged.
// Change 2: each touch's events go to the element it went down on, as a phone's touches do (implicit pointer capture;
// the map also captures a drag itself, which untrusted events cannot). wk-fuzz sent every event to the element under
// the point: a pan that starts on the map and ends over a sheet then lost its lift, the map kept a finger that was gone,
// and the next pan pinched (wk-fuzz seed 1 with change 1 only: "DEAD" at op 23, calm false, a 36 px pan moved the
// walls 571 px).
// If the element a touch went down on has been removed by the time it lifts, the lift goes to what is under the point
// (as the Pointer Events spec has it once the captured element is gone).
// Wait (with change 1): a sheet's code loads the first time it opens, so the check waits 1.2 s (CLOSE_WAIT ms) before
// it looks for one. Without it, a mark tap's sheet could arrive after the check had looked and closed nothing
// (chromium seed 2: "DEAD" at op 15, centre covered, no sheet closed).
// Diagnosis, which changes no verdict: each lift the map never hears (its touch went down on the map, its element was
// removed, and it lifted over something else) is logged under its op. On a DEAD the script also reads the HUD every
// second for 6 s with no input, runs the health check again, then sends a lift of fingers 1 and 2 to the map and reads
// the HUD once more (if that brings it back, the map was holding a finger that had lifted).
// Addition (MODE sheets): open a climb sheet, a profile and the feed the way a climber does (a mark tap, the dock's You,
// its rows), close each, then 30 pans and pinches, each checked: a pan must move the walls, a pinch must scale them.
// Touch is PointerEvents (pointerType touch, ids 1 and 2, reused); setPointerCapture is stubbed, as in wk-fuzz.
// usage: node w2-map2-fuzz.mjs <webkit|chromium> <seed> <ops>       the fuzz
//        node w2-map2-fuzz.mjs <webkit|chromium> sheets             the sheets, then 30 pans and pinches
// PORT (5405): a server of this worktree. CLOSE_WAIT (1200): the wait above, in ms. LIFT_TO: change C.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = new URL('../../../..', import.meta.url).pathname.replace(/\/$/, '');
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5320';
const LIFT_TO = process.env.LIFT_TO ?? 'under';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const errors = [];

const [engine = 'webkit', seed0 = '1', nOps = '60'] = process.argv.slice(2);
const MODE = seed0 === 'sheets' ? 'sheets' : 'fuzz';
let seed = MODE === 'sheets' ? 7 : Number(seed0);
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const b = engine === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch();
const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const page = await ctx.newPage();
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/Failed to load resource/.test(m.text()) && errors.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => errors.push(`pageerror ${e}`));
await page.addInitScript(() => { localStorage.setItem('vekt.gym', 'sst'); localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })); });
// wk-lib's mocks, plus what the climb, profile and feed sheets read (an empty answer where the sheet has an empty state).
await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
await page.route('**/api/gyms/sst', (r) => json(r, sst));
await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
await page.route('**/api/me?gym=*', (r) => json(r, ME));
await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
await page.route('**/api/me/projects', (r) => json(r, { open: [], sent: [], tries: 0 }));
await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 0 }));
await page.route('**/api/me/profile', (r) => json(r, { level: 3, xp: 900, xpToNext: 300, wallMap: true, styles: {}, titles: [], banners: [], faNames: [], faRights: [], history: [] }));
await page.route('**/api/me/progress', (r) => json(r, { pyramid: { d30: { sends: 0, flashes: 0, hardest: null, rows: [] }, d90: { sends: 0, flashes: 0, hardest: null, rows: [] }, all: { sends: 0, flashes: 0, hardest: null, rows: [] } }, bests: { hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: null }, currentRun: 0 }));
await page.route('**/api/me/sessions', (r) => json(r, { sessions: [], weeks: [] }));
await page.route('**/api/me/dna', (r) => json(r, { state: 'no_cap', cap: null, taggedSends: 0, style: null, top: [], skills: [], links: [], halves: [] }));
await page.route('**/api/feed?*', (r) => json(r, { cards: [], nextBefore: null, caughtUp: true, suggestions: [] }));
await page.route('**/api/climbs/*', (r) => {
  const id = new URL(r.request().url()).pathname.split('/').pop();
  return json(r, { id, gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', gradeNumeric: 4, kind: 'boulder', holdColor: '#f5d90a', holdColor2: null, setDate: null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 0, recentSenders: [], youSent: false, youProject: false, live: true, rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null } });
});
await page.routeWebSocket('**/api/**', (ws) => ws.close());
await page.goto(`http://localhost:${PORT}/?mapfirst=1`);
await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
await sleep(1500);
await page.evaluate((liftTo) => {
  for (const f of ['setPointerCapture', 'releasePointerCapture']) Element.prototype[f] = () => {};
  Element.prototype.hasPointerCapture = () => false;
  window.__gaps = { max: 0, at: 0 };
  // Change 2: when the HUD turns calm, how long after the last input.
  window.__lastInput = performance.now();
  for (const k of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'keydown', 'touchstart', 'touchmove', 'touchend']) window.addEventListener(k, () => { window.__lastInput = performance.now(); }, { capture: true, passive: true });
  window.__calms = [];
  const hudEl = () => document.querySelector('[data-map-first-hud]');
  let wasCalm = hudEl()?.getAttribute('data-calm');
  new MutationObserver(() => { const c = hudEl()?.getAttribute('data-calm'); if (c === 'true' && wasCalm !== 'true') window.__calms.push(Math.round(performance.now() - window.__lastInput)); wasCalm = c; }).observe(document.body, { attributes: true, attributeFilter: ['data-calm'], subtree: true });
  let last = performance.now();
  const tick = (t) => { if (t - last > window.__gaps.max) window.__gaps = { max: t - last, at: t }; last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  // A touch's events go to the element it went down on (implicit capture), as on a phone; wk-fuzz sent each event to
  // whatever was under the point, which loses a finger's lift once a sheet covers part of the map (see the header).
  const down = new Map();
  // Diagnosis (sends nothing differently): a lift of a touch that went down on the map but reaches something else, because
  // the element it went down on was removed and what is under the point now is not the map. The map never hears it.
  window.__lost = [];
  const what = (el) => `${el.tagName.toLowerCase()}${[...el.attributes].filter((a) => a.name.startsWith('data-')).slice(0, 2).map((a) => `[${a.name}${a.value ? `=${a.value.slice(0, 20)}` : ''}]`).join('')}`;
  // Change A: the ops name a finger of the gesture (1, the first; 2, the second); each touch of a finger gets a new id.
  // Change B: isPrimary only for a touch that went down while no other harness touch was down.
  let nextId = 100;
  window.__ids = [];
  window.__op = -1;
  // Change D: an element a held touch went down on was removed; what replaced it.
  window.__removed = [];
  const look = (d) => {
    const mark = d.el.closest('[data-chip-wall]');
    const climb = mark?.getAttribute('data-climb-id') ?? null;
    const wallId = mark?.getAttribute('data-chip-wall') ?? d.el.closest('[data-zoom-wall]')?.getAttribute('data-zoom-wall') ?? null;
    const now = climb ? document.querySelector(`[data-climb-id="${climb}"]`) : null;
    const layer = document.querySelector('[data-climbs-left]');
    return {
      op: window.__op,
      ms: Math.round(performance.now() - d.t),
      downOn: d.what,
      gone: !mark ? 'the element' : !mark.isConnected ? 'its mark' : 'its touch span only',
      climbsLayer: layer ? `up (mark size ${layer.getAttribute('data-mark-size')}, was ${d.size})` : 'gone',
      thisClimb: !climb ? 'n/a' : now ? (now.getAttribute('data-at') === d.at ? 'redrawn in place' : `moved ${d.at} -> ${now.getAttribute('data-at')}`) : 'no mark',
      rowCountForWall: wallId ? !!document.querySelector(`[data-row-count="${wallId}"]`) : 'n/a',
      overlay: document.querySelector('[data-map-overlay]')?.getAttribute('data-map-overlay') ?? 'none',
      names: document.querySelector('[data-wall-names]')?.getAttribute('data-wall-names') ?? 'none (turning?)',
      path: location.pathname,
      sheets: [...document.querySelectorAll('[data-sheet]')].map((s) => s.getAttribute('data-sheet')).join(',') || 'none',
      transform: document.querySelector('[data-stage]')?.style.transform ?? '',
    };
  };
  const watch = () => {
    for (const d of down.values()) if (d.inMap && !d.reported && !d.el.isConnected) { d.reported = true; window.__removed.push(look(d)); }
  };
  new MutationObserver(watch).observe(document.body, { childList: true, subtree: true });
  window.__ptr = (type, finger, x, y) => {
    const under = document.elementFromPoint(x, y) ?? document.body;
    const d = down.get(finger);
    let el = type === 'pointerdown' ? under : (d?.el ?? under);
    if (!el.isConnected) el = liftTo === 'removed' && (type === 'pointerup' || type === 'pointercancel') ? el : under;
    let id = d?.id;
    let primary = d?.primary ?? false;
    if (type === 'pointerdown') {
      id = ++nextId;
      window.__ids.push(id);
      primary = down.size === 0;
      const mark = el.closest('[data-chip-wall]');
      down.set(finger, { el, id, primary, t: performance.now(), inMap: !!el.closest('[data-map-viewport]'), what: what(el), at: mark?.getAttribute('data-at') ?? null, size: document.querySelector('[data-climbs-left]')?.getAttribute('data-mark-size') ?? null });
    }
    if (id === undefined) return;
    if (type === 'pointerup' || type === 'pointercancel') {
      down.delete(finger);
      if (d?.inMap && !(el.isConnected && el.closest('[data-map-viewport]'))) window.__lost.push(`${type} ${id}: went down on ${d.what} (${d.el.isConnected ? 'still there' : 'removed since'}), lifted ${el.isConnected ? `over ${what(el.closest('[data-sheet]') ?? el)}` : 'to the removed element'}`);
    }
    el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: primary, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1 }));
  };
}, LIFT_TO);
const ptr = (type, id, x, y) => page.evaluate(([t, i, a, c]) => window.__ptr(t, i, a, c), [type, id, x, y]);
const log = [];
const ops = {
  async tapAt(x, y) { await ptr('pointerdown', 1, x, y); await sleep(40); await ptr('pointerup', 1, x, y); },
  async pan() { const [x, y] = [60 + rnd() * 270, 150 + rnd() * 400]; const [dx, dy] = [(rnd() - 0.5) * 240, (rnd() - 0.5) * 240]; await ptr('pointerdown', 1, x, y); for (let i = 1; i <= 8; i++) { await ptr('pointermove', 1, x + (dx * i) / 8, y + (dy * i) / 8); await sleep(16); } if (rnd() < 0.5) await sleep(120); await ptr('pointerup', 1, x + dx, y + dy); },
  async pinch() { const [cx, cy] = [120 + rnd() * 150, 250 + rnd() * 250]; const [r0, r1] = rnd() < 0.5 ? [30, 110] : [110, 30]; const th = rnd() * 3; const p = (r, s) => [cx + Math.cos(th) * r * s, cy + Math.sin(th) * r * s]; await ptr('pointerdown', 1, ...p(r0, 1)); await ptr('pointerdown', 2, ...p(r0, -1)); for (let i = 1; i <= 8; i++) { const r = r0 + ((r1 - r0) * i) / 8; await ptr('pointermove', 1, ...p(r, 1)); await ptr('pointermove', 2, ...p(r, -1)); await sleep(16); } if (rnd() < 0.5) await sleep(rnd() * 300); await ptr('pointerup', 2, ...p(r1, -1)); if (rnd() < 0.3) await sleep(100); await ptr('pointerup', 1, ...p(r1, 1)); },
  async twist() { const [cx, cy] = [150 + rnd() * 90, 300 + rnd() * 150]; const t0 = rnd() * 3, dt = (rnd() - 0.5) * 2; const p = (t, s) => [cx + Math.cos(t) * 70 * s, cy + Math.sin(t) * 70 * s]; await ptr('pointerdown', 1, ...p(t0, 1)); await ptr('pointerdown', 2, ...p(t0, -1)); for (let i = 1; i <= 10; i++) { await ptr('pointermove', 1, ...p(t0 + (dt * i) / 10, 1)); await ptr('pointermove', 2, ...p(t0 + (dt * i) / 10, -1)); await sleep(16); } await ptr('pointerup', 2, ...p(t0 + dt, -1)); await ptr('pointerup', 1, ...p(t0 + dt, 1)); },
  async tapOverlay() { const sel = pick(['[data-zoom-wall]', '[data-zoom-structure]', '[data-chip-wall]']); const at = await page.evaluate((sel) => { const els = [...document.querySelectorAll(sel)].map((e) => { const r = (e.querySelector('[data-mark]') ?? e).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }).filter(([x, y]) => x > 20 && x < innerWidth - 20 && y > 80 && y < innerHeight - 100); return els; }, sel).then((l) => (l.length ? pick(l) : null)); if (at) { log.push(`  ${sel}`); await ops.tapAt(...at); } },
  async tapWall() { const pts = await page.evaluate(() => { const out = []; for (let y = 110; y < innerHeight - 110; y += 14) for (let x = 24; x < innerWidth - 24; x += 14) { const el = document.elementFromPoint(x, y); if (el?.closest('[data-layer="base"] [data-wall-id]') && !el.closest('[data-zoom-wall],[data-zoom-structure],[data-chip-wall]')) out.push([x, y]); } return out; }); if (pts.length) await ops.tapAt(...pick(pts)); },
  async hold() { const at = await page.evaluate(() => { const els = [...document.querySelectorAll('[data-chip-wall]')].map((e) => { const r = (e.querySelector('[data-mark]') ?? e).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }).filter(([x, y]) => x > 30 && x < innerWidth - 30 && y > 120 && y < innerHeight - 120); return els; }).then((l) => (l.length ? pick(l) : null)); if (!at) return; const how = pick(['release', 'cancel', 'second', 'drag']); log.push(`  ${how}`); await ptr('pointerdown', 1, ...at); await sleep(300); if (how === 'drag') { for (let i = 1; i <= 5; i++) { await ptr('pointermove', 1, at[0] + 14 * i, at[1] - 10 * i); await sleep(16); } } if (how === 'cancel') await ptr('pointercancel', 1, ...at); else if (how === 'second') { await ptr('pointerdown', 2, at[0] + 60, at[1] + 60); await ptr('pointerup', 2, at[0] + 60, at[1] + 60); await ptr('pointerup', 1, ...at); } else await ptr('pointerup', 1, at[0] + (how === 'drag' ? 70 : 0), at[1] - (how === 'drag' ? 50 : 0)); },
  async recentre() { const at = await page.evaluate(() => { const e = document.querySelector('[data-control="back"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); if (at) await page.touchscreen.tap(...at); },
  async wait() { await sleep(rnd() * 400); },
};

// What is over the map, and whether the map under it is still live; then it is closed (Escape, as a keyboard would).
const sheetsSeen = { sheet: 0, zoneCard: 0, liveUnder: 0 };
async function closeOverlays() {
  // A sheet's code loads the first time it opens (mapfirst/registry.ts), so give a tap's sheet time to arrive.
  await sleep(Number(process.env.CLOSE_WAIT ?? 1200));
  const up = await page.evaluate(() => ({
    sheet: [...document.querySelectorAll('[data-sheet]')].map((s) => s.getAttribute('data-sheet')).join(',') || (location.pathname !== '/' ? location.pathname : ''),
    zoneCard: !!document.querySelector('[data-zone-card]'),
    inert: !!document.querySelector('[inert]'),
    hud: !!document.querySelector('[data-map-first-hud]'),
  }));
  if (!up.sheet && !up.zoneCard) return null;
  if (up.sheet) sheetsSeen.sheet += 1;
  if (up.zoneCard) sheetsSeen.zoneCard += 1;
  if (!up.inert && up.hud) sheetsSeen.liveUnder += 1;
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape');
    await sleep(700);
    if (await page.evaluate(() => !document.querySelector('[data-sheet], [data-zone-card]'))) break;
  }
  return up;
}
// wk-fuzz's health check, unchanged.
const health = async () => {
  await sleep(1500);
  return page.evaluate(async () => {
    const vp = document.querySelector('[data-map-viewport]');
    const hud = document.querySelector('[data-map-first-hud]');
    const dock = document.querySelector('[data-dock-bar]');
    const c = dock && { opacity: getComputedStyle(dock).opacity, pointerEvents: getComputedStyle(dock).pointerEvents };
    const calm = hud?.getAttribute('data-calm');
    // Read with the dock's opacity, before the pans (a log bar can leave during them).
    const logBar = document.querySelector('[data-log-bar]')?.getAttribute('data-log-bar') ?? null;
    const dockAway = !!document.querySelector('[data-dock-bar][data-dock-away]');
    const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    // Read now: the pans below re-render the labels, and a name that was at the centre may be off the page by the end,
    // which read afterwards looked like a centre covered by something outside the map (review, chromium seed 2 op 31).
    const topIn = !!(top && vp.contains(top));
    const said = (el) => el ? `${el.tagName.toLowerCase()}${[...el.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'role' || a.name === 'aria-label').map((a) => `[${a.name}=${a.value.slice(0, 30)}]`).join('')}` : 'nothing';
    const chain = []; for (let e = top; e && chain.length < 4; e = e.parentElement) chain.push(said(e));
    const wall = document.querySelector('[data-layer="base"] [data-walls] > [data-wall-id]');
    const fire = (t, id, x, y) => window.__ptr(t, id, x, y);
    let moved = 0;
    const pans = [];
    let scale = 0;
    for (const dir of [1, -1]) {
      const r0 = wall.getBoundingClientRect();
      fire('pointerdown', 1, 195, 330); for (let i = 1; i <= 6; i++) { fire('pointermove', 1, 195 + dir * i * 6, 330); await new Promise((r) => setTimeout(r, 16)); } fire('pointerup', 1, 195 + dir * 36, 330);
      await new Promise((r) => setTimeout(r, 900));
      const r1 = wall.getBoundingClientRect();
      pans.push(Math.round(Math.abs(r1.left - r0.left)));
      scale = Math.max(scale, Math.abs(r1.width - r0.width));
      moved = Math.max(moved, Math.abs(r1.left - r0.left));
    }
    return { calm, hud: !!hud, dockOpacity: c && c.opacity, dockEvents: c && c.pointerEvents, centreInMap: topIn, centre: topIn ? 'map' : chain.join(' < '), inert: !!document.querySelector('[inert]'), sheets: !!document.querySelector('[data-wall-sheet],[data-climb-tile]'), movedByPan: Math.round(moved), pans, scaleChange: Math.round(scale * 10) / 10, logBar, dockAway, gap: Math.round(window.__gaps.max) };
  });
};
// Change 1: the HUD verdict as before, and the pan's own: one-finger distance (60-160 px) and no scale change.
const panBad = (h) => h.movedByPan < 60 || h.movedByPan > 160 || h.scaleChange > 1;
// With a log bar up (a hold op's flick logged a climb), the dock steps away on purpose (shell2: the bar sits in its place).
const dockDown = (h) => !h.logBar && (h.dockOpacity !== '1' || h.dockEvents !== 'auto');
const deadOf = (h) => h.calm !== 'true' || !h.hud || dockDown(h) || !h.centreInMap || h.inert || h.sheets || h.movedByPan < 5 || panBad(h);

let bad = null;
if (MODE === 'fuzz') {
  const names = Object.keys(ops);
  const weights = { tapOverlay: 3, pan: 3, pinch: 3, twist: 2, tapWall: 2, hold: 2, recentre: 1, wait: 1, tapAt: 0 };
  const bag = names.flatMap((n) => Array(weights[n] ?? 1).fill(n));
  let lostSeen = 0;
  let removedSeen = 0;
  for (let i = 0; i < Number(nOps); i++) {
    const op = pick(bag);
    log.push(`${i} ${op}`);
    await page.evaluate((n) => { window.__op = n; }, i);
    try { await ops[op](); } catch (e) { log.push(`  threw ${e}`); }
    for (const l of await page.evaluate((n) => window.__lost.slice(n), lostSeen)) { log.push(`  lost lift: ${l}`); lostSeen += 1; }
    for (const r of await page.evaluate((n) => window.__removed.slice(n), removedSeen)) { log.push(`  removed under a held touch: ${JSON.stringify(r)}`); console.log(`  op ${i} ${op}${log.at(-2)?.startsWith('  ') ? ` (${log.at(-2).trim()})` : ''}: removed under a held touch: ${JSON.stringify(r)}`); removedSeen += 1; }
    if (i % 8 === 7 || i === Number(nOps) - 1) {
      const up = await closeOverlays();
      const h = await health();
      const dead = deadOf(h);
      console.log(i, dead ? (panBad(h) ? 'DEAD (pan)' : 'DEAD') : 'ok', up ? `(closed ${up.sheet || ''}${up.zoneCard ? ' zone card' : ''}; under it inert ${up.inert}, hud ${up.hud})` : '', JSON.stringify(h));
      if (dead) {
        // Diagnosis only (the verdict stands): with no input, does the HUD come back on its own, and after one more pan?
        const idle = [];
        for (let k = 0; k < 6; k++) { await sleep(1000); idle.push(await page.evaluate(() => `${document.querySelector('[data-map-first-hud]')?.getAttribute('data-calm')}/${getComputedStyle(document.querySelector('[data-dock-bar]')).opacity}`)); }
        console.log('  calm/dock opacity each second, no input:', idle.join(' '));
        console.log('  health again (its pan is input):', JSON.stringify(await health()));
        // If the map still holds a finger that lifted, a lift sent straight to it for each finger settles it.
        const calmAfterLifts = await page.evaluate(async () => {
          const vp = document.querySelector('[data-map-viewport]');
          for (const id of window.__ids) vp.dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: true, cancelable: true, composed: true, clientX: 195, clientY: 330, button: 0, buttons: 0 }));
          await new Promise((r) => setTimeout(r, 1200));
          return `${document.querySelector('[data-map-first-hud]')?.getAttribute('data-calm')}/${getComputedStyle(document.querySelector('[data-dock-bar]')).opacity}`;
        });
        console.log('  calm/dock opacity after a lift of every id used so far sent to the map:', calmAfterLifts);
        console.log('  lifts the map missed so far:', JSON.stringify(await page.evaluate(() => window.__lost)));
        bad = h;
        break;
      }
    }
  }
} else {
  // A tap on a zone's count closes in on it, so its marks show.
  const wallBox = () => page.evaluate(() => { const r = document.querySelector('[data-layer="base"] [data-walls] > [data-wall-id]').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width }; });
  const centreOf = (sel) => page.evaluate((sel) => { const els = [...document.querySelectorAll(sel)].map((e) => { const r = (e.querySelector('[data-mark]') ?? e).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }).filter(([x, y]) => x > 40 && x < innerWidth - 40 && y > 90 && y < innerHeight * 0.45 && document.elementFromPoint(x, y)?.closest(sel)); return els[0] ?? null; }, sel);
  const steps = [];
  const step = (name, ok, got = '') => { steps.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got ? ` (${got})` : ''}`); if (!ok) bad = bad ?? { step: name }; };
  const z = await page.evaluate(() => { const e = document.querySelector('[data-zone-count] [data-count-zone]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  if (z) await ops.tapAt(...z);
  await page.waitForSelector('[data-left-climb]', { timeout: 8000 }).catch(() => {});
  await sleep(1200);
  const mark = await centreOf('[data-left-climb]');
  if (mark) await ops.tapAt(...mark);
  const climb = await page.waitForSelector('[data-sheet="climb"]', { timeout: 3000 }).then(() => true, () => false);
  const live1 = await page.evaluate(() => ({ path: location.pathname, inert: !!document.querySelector('[inert]'), hud: !!document.querySelector('[data-map-first-hud]') }));
  step('a mark tap opens the climb sheet, the map live under it', climb && /^\/climb\//.test(live1.path) && !live1.inert && live1.hud, JSON.stringify(live1));
  await closeOverlays();
  for (const [row, name] of [['you-projects', 'projects'], ['you-feed', 'feed']]) {
    await page.click('[data-control="you"]');
    const you = await page.waitForSelector('[data-sheet="you"]', { timeout: 3000 }).then(() => true, () => false);
    await sleep(600);
    if (you) await page.click(`[data-row="${row}"]`);
    const open = await page.waitForSelector(`[data-sheet="${name}"]`, { timeout: 3000 }).then(() => true, () => false);
    const live = await page.evaluate(() => ({ path: location.pathname, inert: !!document.querySelector('[inert]'), hud: !!document.querySelector('[data-map-first-hud]') }));
    step(`You, then ${name}: its sheet opens, the map live under it`, you && open && !live.inert && live.hud, JSON.stringify(live));
    await sleep(800);
    await closeOverlays();
    step(`${name} closed: back on the map`, await page.evaluate(() => location.pathname === '/' && !document.querySelector('[data-sheet]')));
  }
  // 30 pans and pinches, each one checked, from the whole gym (Whole gym, if the camera is away), a pinch in before
  // each pinch out, so none of them meets a zoom limit.
  if (await page.$('[data-control="back"]')) {
    await page.click('[data-control="back"]');
    await sleep(1500);
  }
  let pans = 0;
  let pinches = 0;
  for (let i = 0; i < 30; i++) {
    const before = await wallBox();
    if (i % 2 === 0) {
      const [x, y, dx] = [120 + rnd() * 150, 200 + rnd() * 250, (i % 4 === 0 ? 1 : -1) * 90];
      await ptr('pointerdown', 1, x, y);
      for (let k = 1; k <= 8; k++) { await ptr('pointermove', 1, x + (dx * k) / 8, y); await sleep(16); }
      await ptr('pointerup', 1, x + dx, y);
      await sleep(700);
      const after = await wallBox();
      if (Math.abs(after.left - before.left) > 5) pans += 1;
      else log.push(`pan ${i} did not move the walls: ${JSON.stringify([before, after])}`);
    } else {
      const [cx, cy] = [195, 380];
      const [r0, r1] = i % 4 === 1 ? [40, 110] : [110, 40];
      await ptr('pointerdown', 1, cx + r0, cy); await ptr('pointerdown', 2, cx - r0, cy);
      for (let k = 1; k <= 8; k++) { const r = r0 + ((r1 - r0) * k) / 8; await ptr('pointermove', 1, cx + r, cy); await ptr('pointermove', 2, cx - r, cy); await sleep(16); }
      await ptr('pointerup', 2, cx - r1, cy); await ptr('pointerup', 1, cx + r1, cy);
      await sleep(900);
      const after = await wallBox();
      if (Math.abs(after.width - before.width) > 1) pinches += 1;
      else log.push(`pinch ${i} did not scale the walls: ${JSON.stringify([before, after])}`);
    }
  }
  step('30 pans and pinches after the sheets: every pan moved the walls, every pinch scaled them', pans === 15 && pinches === 15, `${pans} of 15 pans, ${pinches} of 15 pinches`);
  const h = await health();
  step('then wk-fuzz health: calm, dock up, centre on the map, nothing inert, a pan moves it', !deadOf(h), JSON.stringify(h));
  console.log(steps.join('\n'));
}
const errs = errors.filter((e) => !/preloaded/.test(e));
const calms = await page.evaluate(() => window.__calms);
const late = calms.filter((ms) => ms >= 1450);
console.log(`calm after the last input: ${calms.length} times, slowest ${Math.max(0, ...calms)} ms; 1.45 s or later (the backstop's): ${late.length}${late.length ? ` (${late.join(', ')} ms)` : ''}`);
console.log(engine, MODE === 'fuzz' ? `seed ${seed0}` : 'sheets', bad ? 'FROZE' : 'survived', `worst frame gap ${await page.evaluate(() => Math.round(window.__gaps.max))} ms`, `sheets closed ${sheetsSeen.sheet}, zone cards ${sheetsSeen.zoneCard}, live under them ${sheetsSeen.liveUnder}`, `lifts the map missed ${await page.evaluate(() => window.__lost.length)}`, `elements removed under a held touch ${await page.evaluate(() => window.__removed.length)}`, `lift to ${LIFT_TO}`, errs.length ? errs : '');
if (bad) console.log(log.slice(-25).join('\n'));
await b.close();
