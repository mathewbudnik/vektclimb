// glass-all's all-missed-lift.mjs, copied for wave 2 (map2): what the map-first map does once it misses one finger's lift.
// Each touch gets a new pointer id, as on a phone, so a later touch never replaces the finger the map is still holding.
// Three ways the lift can be missed (MODEL, the second argument):
//   never     the original: finger 7 goes down on the map and its lift is never sent anywhere.
//   outside   closed in on Hummingbird, finger 7 goes down on a climb mark's touch span; a sheet-sized cover arrives over the
//             screen from just above the mark down and the span is removed (a re-render), then the lift goes to what is under the point: the cover.
//             This is the Pointer Events rule once the element a touch went down on is gone (glass-all's fuzz, op 59).
//   detached  as outside, but the lift is sent to the removed span itself (an engine that keeps a touch's first target).
// Steps: a control pan; finger 7 goes down (and, per MODEL, its lift is missed); three 36 px pans (ids 8, 9, 10); 3 s with no
// input; then finger 7's lift is sent to the map and one more pan. Prints the HUD (data-calm, dock opacity) and how far the
// walls moved after each step. As in glass-all's script, untrusted pointers cannot be captured, so capture is stubbed, and
// every event goes to the element under the point (or, for `detached`, to the span).
// usage: node w2-map2-missed-lift.mjs <webkit|chromium> [never|outside|detached]     needs a server of this worktree on 5405
import { hud, launch, mock, openMap, sleep, wallLeft, context } from './w2-map2-lib.mjs';

const engine = process.argv[2] ?? 'webkit';
const MODEL = process.argv[3] ?? 'never';
const b = await launch(engine);
const ctx = await context(b);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror ${e}`));
await mock(page);
await openMap(page);
await page.evaluate(() => {
  for (const f of ['setPointerCapture', 'releasePointerCapture']) Element.prototype[f] = () => {};
  Element.prototype.hasPointerCapture = () => false;
});
const ptr = (type, id, x, y) => page.evaluate(([t, i, a, c]) => (document.elementFromPoint(a, c) ?? document.body).dispatchEvent(new PointerEvent(t, { pointerId: i, pointerType: 'touch', isPrimary: i !== 21, bubbles: true, cancelable: true, composed: true, clientX: a, clientY: c, button: 0, buttons: t === 'pointerup' ? 0 : 1 })), [type, id, x, y]);
// Pans go right on odd ids and left on even ones, so the gym view (the model `never`) never reaches the camera's limit.
const pan = async (id) => {
  const b0 = await wallLeft(page);
  const dir = id % 2 ? 1 : -1;
  await ptr('pointerdown', id, 195, 330);
  for (let i = 1; i <= 6; i++) { await ptr('pointermove', id, 195 + dir * i * 6, 330); await sleep(16); }
  await ptr('pointerup', id, 195 + dir * 36, 330);
  await sleep(1500);
  return Math.round(Math.abs((await wallLeft(page)) - b0));
};
const out = [`model ${MODEL}`];
if (MODEL !== 'never') {
  // Close in on Hummingbird (a tap on its name), so the climb marks are on the map.
  const at = await page.evaluate(() => { const r = document.querySelector('[data-zoom-structure="Hummingbird"]')?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
  if (!at) throw new Error('no Hummingbird name to tap');
  await ptr('pointerdown', 4, ...at);
  await sleep(40);
  await ptr('pointerup', 4, ...at);
  await sleep(900);
  // A two-finger spread about the middle (ids 20, 21; 21 is the second touch, so not primary), 2.5x: the structure's framing
  // alone still shows counts.
  const pinch = async (type, d) => { await ptr(type, 20, 195 - d, 500); await ptr(type, 21, 195 + d, 500); };
  await pinch('pointerdown', 40);
  for (let i = 1; i <= 10; i++) { await pinch('pointermove', 40 + i * 6); await sleep(16); }
  await pinch('pointerup', 100);
  await page.waitForSelector('[data-chip-hit]', { state: 'attached', timeout: 5000 });
  await sleep(1500);
}
out.push(`at rest: ${await hud(page)}`);
out.push(`control, a 36 px pan (id 5): walls moved ${await pan(5)} px; then ${await hud(page)}`);
if (MODEL === 'never') {
  await ptr('pointerdown', 7, 120, 420);
  await sleep(1000);
  out.push(`finger 7 down, its lift never sent: ${await hud(page)}`);
} else {
  // The lowest mark on the screen (clear of the top bar and the dock); the cover then arrives over it.
  const mark = await page.evaluate(() => {
    const spans = [...document.querySelectorAll('[data-chip-hit]')].map((s) => { const r = s.getBoundingClientRect(); return { s, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const m = spans.filter((p) => p.y > 120 && p.y < innerHeight - 140 && p.x > 30 && p.x < innerWidth - 30 && document.elementFromPoint(p.x, p.y) === p.s).sort((a, b) => b.y - a.y)[0];
    if (!m) return null;
    m.s.setAttribute('data-held', '');
    return [m.x, m.y];
  });
  if (!mark) throw new Error('no climb mark below the pan line');
  await page.evaluate(([x, y]) => {
    const span = document.querySelector('[data-held]');
    span.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: 1 }));
    window.__held = span;
  }, mark);
  await sleep(120);
  // The span goes (a re-render) and a sheet-sized cover arrives over the lower screen.
  await page.evaluate((y) => {
    const cover = document.createElement('div');
    cover.setAttribute('data-test-cover', '');
    Object.assign(cover.style, { position: 'fixed', left: '0', right: '0', top: `${Math.round(y - 30)}px`, bottom: '0', zIndex: '50', background: 'rgb(30 30 34 / 0.6)' });
    document.body.append(cover);
    window.__held.remove();
  }, mark[1]);
  await sleep(180);
  await page.evaluate(([x, y, model]) => {
    const to = model === 'detached' ? window.__held : document.elementFromPoint(x, y);
    to.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: 0 }));
  }, [...mark, MODEL]);
  await sleep(300);
  await page.evaluate(() => document.querySelector('[data-test-cover]')?.remove());
  await sleep(700);
  out.push(`finger 7 down on a mark's span, span removed, lift sent to ${MODEL === 'detached' ? 'the removed span' : 'the cover over the point'}: ${await hud(page)}`);
}
for (const id of [8, 9, 10]) out.push(`a 36 px pan (id ${id}): walls moved ${await pan(id)} px; 1.5 s later ${await hud(page)}`);
await sleep(3000);
out.push(`3 s more, no input: ${await hud(page)}`);
await page.evaluate(() => document.querySelector('[data-map-viewport]').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', bubbles: true, cancelable: true, composed: true, clientX: 120, clientY: 420, button: 0, buttons: 0 })));
await sleep(1200);
out.push(`finger 7's lift sent to the map: ${await hud(page)}`);
out.push(`a 36 px pan (id 11): walls moved ${await pan(11)} px; then ${await hud(page)}`);
console.log(engine);
console.log(out.join('\n'));
if (errors.length) console.log(errors.join('\n'));
await b.close();
