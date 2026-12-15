// Item 1: random touch sequences on the map-first screen, then a health check that the map still answers.
// Touch is dispatched as PointerEvents (pointerType touch) on the element under the point, because Playwright's WebKit can only tap.
// Untrusted events cannot capture a pointer, so setPointerCapture is stubbed: a harness limit, not the app's behaviour.
// usage: node wk-fuzz.mjs <webkit|chromium> <seed> <ops>
import { launch, open, sleep, errors, pw, PORT } from './wk-lib.mjs';
const [engine = 'webkit', seed0 = '1', nOps = '60'] = process.argv.slice(2);
let seed = Number(seed0);
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const b = engine === 'webkit' ? await launch() : await pw.chromium.launch();
const { page } = await open(b, '/?mapfirst=1', { device: 'iPhone 13' });
await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
await sleep(1500);
await page.evaluate(() => {
  for (const f of ['setPointerCapture', 'releasePointerCapture']) Element.prototype[f] = () => {};
  Element.prototype.hasPointerCapture = () => false;
  window.__gaps = { max: 0, at: 0 };
  let last = performance.now();
  const tick = (t) => { if (t - last > window.__gaps.max) window.__gaps = { max: t - last, at: t }; last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.__ptr = (type, id, x, y) => {
    const el = document.elementFromPoint(x, y) ?? document.body;
    el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1 }));
  };
});
const W = 390, H = 664;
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
const names = Object.keys(ops);
const weights = { tapOverlay: 3, pan: 3, pinch: 3, twist: 2, tapWall: 2, hold: 2, recentre: 1, wait: 1, tapAt: 0 };
const bag = names.flatMap((n) => Array(weights[n] ?? 1).fill(n));
const health = async () => {
  await sleep(1500);
  if (process.env.TRACE) for (let i = 0; i < 6; i++) { console.log('  dock', await page.evaluate(() => [getComputedStyle(document.querySelector('[data-dock-bar]')).opacity, document.querySelector('[data-map-first-hud]').getAttribute('data-calm'), document.visibilityState].join(' '))); await sleep(500); }
  return page.evaluate(async () => {
    const vp = document.querySelector('[data-map-viewport]');
    const hud = document.querySelector('[data-map-first-hud]');
    const dock = document.querySelector('[data-dock-bar]');
    const c = dock && { opacity: getComputedStyle(dock).opacity, pointerEvents: getComputedStyle(dock).pointerEvents };
    const calm = hud?.getAttribute('data-calm');
    const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    const wall = document.querySelector('[data-layer="base"] [data-walls] > [data-wall-id]');
    const before = wall.getBoundingClientRect().left;
    const fire = (t, id, x, y) => window.__ptr(t, id, x, y);
    let moved = 0;
    for (const dir of [1, -1]) {
      const b0 = wall.getBoundingClientRect().left;
      fire('pointerdown', 1, 195, 330); for (let i = 1; i <= 6; i++) { fire('pointermove', 1, 195 + dir * i * 6, 330); await new Promise((r) => setTimeout(r, 16)); } fire('pointerup', 1, 195 + dir * 36, 330);
      await new Promise((r) => setTimeout(r, 900));
      moved = Math.max(moved, Math.abs(wall.getBoundingClientRect().left - b0));
    }
    return { calm, hud: !!hud, dockOpacity: c && c.opacity, dockEvents: c && c.pointerEvents, centreInMap: !!(top && vp.contains(top)), inert: !!document.querySelector('[inert]'), sheets: !!document.querySelector('[data-wall-sheet],[data-climb-tile]'), movedByPan: Math.round(moved), gap: Math.round(window.__gaps.max) };
  });
};
let bad = null;
for (let i = 0; i < Number(nOps); i++) {
  const op = pick(bag);
  log.push(`${i} ${op}`);
  try { await ops[op](); } catch (e) { log.push(`  threw ${e}`); }
  if (i % 8 === 7 || i === Number(nOps) - 1) {
    const h = await health();
    const dead = h.calm !== 'true' || !h.hud || h.dockOpacity !== '1' || h.dockEvents !== 'auto' || !h.centreInMap || h.inert || h.sheets || h.movedByPan < 5;
    console.log(i, dead ? 'DEAD' : 'ok', JSON.stringify(h));
    if (dead) { bad = h; break; }
  }
}
const errs = errors.filter((e) => !/preloaded/.test(e));
console.log(engine, 'seed', seed0, bad ? 'FROZE' : 'survived', errs.length ? errs : '');
if (bad) console.log(log.slice(-25).join('\n'));
await b.close();
