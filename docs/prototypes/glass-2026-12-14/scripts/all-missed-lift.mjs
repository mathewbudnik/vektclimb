// What the map-first map does once it misses one finger's lift (found by all-fuzz.mjs, webkit seed 2, op 59: a hold
// went down on a mark's span[data-chip-hit], the span was removed, and the pointercancel landed on the climb sheet).
// Each touch gets a new pointer id, as on a phone, so a later touch never replaces the finger the map is still holding.
// Steps: a control pan; finger 7 goes down on the map and its lift is never sent; three 36 px pans (ids 8, 9, 10); 3 s
// with no input; then finger 7's lift is sent to the map and one more pan. Prints the HUD (data-calm, dock opacity) and
// how far the walls moved after each step.
// Result on 2026-12-15 (both engines alike): the control pan moved the walls 105 px with the HUD up. After the missed
// lift, the pans moved them 78, 164 and 62 px and the HUD stayed hidden, also 3 s later. Sending finger 7's lift brought
// the HUD back at once, and the next pan moved them 104-105 px.
// usage: node all-missed-lift.mjs <webkit|chromium>      needs a vite server of this worktree on PORT (5320)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-all';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5320';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const engine = process.argv[2] ?? 'webkit';
const b = engine === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch();
const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const page = await ctx.newPage();
await page.addInitScript(() => { localStorage.setItem('vekt.gym', 'sst'); localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })); });
await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
await page.route('**/api/gyms/sst', (r) => json(r, sst));
await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
await page.route('**/api/me?gym=*', (r) => json(r, ME));
await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
await page.routeWebSocket('**/api/**', (ws) => ws.close());
await page.goto(`http://localhost:${PORT}/?mapfirst=1`);
await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
await sleep(1500);
// As in wk-fuzz: untrusted pointers cannot be captured, so capture is stubbed; each event goes to the element under the point.
await page.evaluate(() => {
  for (const f of ['setPointerCapture', 'releasePointerCapture']) Element.prototype[f] = () => {};
  Element.prototype.hasPointerCapture = () => false;
});
const ptr = (type, id, x, y) => page.evaluate(([t, i, a, c]) => (document.elementFromPoint(a, c) ?? document.body).dispatchEvent(new PointerEvent(t, { pointerId: i, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: a, clientY: c, button: 0, buttons: t === 'pointerup' ? 0 : 1 })), [type, id, x, y]);
const hud = () => page.evaluate(() => `calm ${document.querySelector('[data-map-first-hud]')?.getAttribute('data-calm')}, dock ${getComputedStyle(document.querySelector('[data-dock-bar]')).opacity}`);
const wallLeft = () => page.evaluate(() => document.querySelector('[data-layer="base"] [data-walls] > [data-wall-id]').getBoundingClientRect().left);
const pan = async (id) => {
  const b0 = await wallLeft();
  await ptr('pointerdown', id, 195, 330);
  for (let i = 1; i <= 6; i++) { await ptr('pointermove', id, 195 + i * 6, 330); await sleep(16); }
  await ptr('pointerup', id, 231, 330);
  await sleep(1500);
  return Math.round(Math.abs((await wallLeft()) - b0));
};
const out = [`at rest: ${await hud()}`];
out.push(`control, a 36 px pan (id 5): walls moved ${await pan(5)} px; then ${await hud()}`);
await ptr('pointerdown', 7, 120, 420);
await sleep(1000);
out.push(`finger 7 down, its lift never sent: ${await hud()}`);
for (const id of [8, 9, 10]) out.push(`a 36 px pan (id ${id}): walls moved ${await pan(id)} px; 1.5 s later ${await hud()}`);
await sleep(3000);
out.push(`3 s more, no input: ${await hud()}`);
await page.evaluate(() => document.querySelector('[data-map-viewport]').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', bubbles: true, cancelable: true, composed: true, clientX: 120, clientY: 420, button: 0, buttons: 0 })));
await sleep(1200);
out.push(`finger 7's lift sent to the map: ${await hud()}`);
out.push(`a 36 px pan (id 11): walls moved ${await pan(11)} px; then ${await hud()}`);
console.log(engine);
console.log(out.join('\n'));
await b.close();
