// Click-through of hold-and-drag to swap on the map board (the mock's day), at 390 x 844 with real touch and at
// 1440 x 900 with a mouse: a plain tap still opens the panel; a quick drag that starts on a boulder pans the map and
// swaps nothing; a press that drifts 7 px and holds lifts without moving the map; dragged to the edge it slides the map
// along under the finger; let go on nothing it swaps nothing; dropped on another boulder the two trade grade, colour and
// finished in one write. Logs what it finds and any console errors.
// Run: node docs/prototypes/setter-whiteboard-2026-12-15/task7-check.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { TODAY, boardState, installMapBoardApi } from './map-board-mock.mjs';

const HERE = new URL('.', import.meta.url).pathname;
const pw = createRequire(`${HERE}../../../package.json`)('playwright');
const BASE = process.env.BASE ?? 'http://localhost:5187';
const OUT = process.env.OUT ?? `${HERE}check`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await pw.chromium.launch();
let failures = 0;
const WALL = 'sst-w4493'; // Zone 7: Juliana's section has V3 red, V5 blue, V1 yellow, V7 green
const [A, B, C] = [0, 1, 2].map((p) => `${WALL}|0|${p}`);

async function run(name, viewport, touch) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The refused swap's 409 is the browser logging the expected answer, not the app.
  page.on('console', (m) => m.type() === 'error' && !/status of 409/.test(m.text()) && errors.push(m.text()));
  const io = { missed: [], log: [], aborted: [] };
  const state = boardState();
  const zone = state.zones.find((z) => z.id === WALL);
  const climb = (s, p) => zone.climbs.find((c) => c.stretch === s && c.pos === p);
  climb(0, 0).status = 5; // V3 red is finished, so the swap carries the tick over
  await installMapBoardApi(page, state, io);
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  await page.goto(`${BASE}/setter/sst/day/${TODAY}`);
  await page.waitForSelector('[data-map-board]', { timeout: 30000 });
  await sleep(1500);
  const shot = (n) => page.screenshot({ path: `${OUT}/task7-${name}-${n}.jpg`, type: 'jpeg', quality: 84 });
  const say = (what) => console.log(`[${name}] ${what}`);
  const check = (ok, what) => {
    if (!ok) failures++;
    say(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  };
  const chip = (k) => page.locator(`[data-spot="${k}"]`);
  const centre = async (k) => {
    const r = await chip(k).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const face = async (k) => {
    const l = chip(k);
    return `${await l.getAttribute('data-spot-grade')}/${await l.getAttribute('data-spot-colour')}/${(await l.getAttribute('data-spot-done')) != null ? 'done' : 'open'}`;
  };
  const swaps = () => io.log.filter((w) => w.includes('/climbs/swap')).length;
  // One finger (CDP touch) or the mouse.
  const down = async ([x, y]) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }) : (await page.mouse.move(x, y), page.mouse.down()));
  const move = async ([x, y]) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }) : page.mouse.move(x, y));
  const up = async () => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());
  /** Moves from `from` to `to` in `n` steps, `ms` apart. */
  const glide = async (from, to, n, ms) => {
    for (let i = 1; i <= n; i++) {
      await move([from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n]);
      await sleep(ms);
    }
  };

  await shot('1-day');
  await page.locator(`[data-setter-label="${WALL}"]`).click();
  await sleep(1400);
  say(`Zone 7 open: ${A}=${await face(A)} ${B}=${await face(B)} ${C}=${await face(C)}`);

  // 1. A plain tap still opens the panel (and a second closes it).
  const a0 = await centre(A);
  await down(a0);
  await sleep(60);
  await up();
  await sleep(500);
  check((await page.locator('[data-grade-panel]').getAttribute('data-grade-panel').catch(() => null)) === A, 'a plain tap opens the boulder’s panel');
  await shot('2-tap');
  await down(a0);
  await sleep(60);
  await up();
  await sleep(500);
  check((await page.locator('[data-grade-panel]').count()) === 0, 'a second tap closes it');

  // 2. A quick drag that starts on a boulder: 40 px in 100 ms, then held past the hold and let go. The map moved; nothing lifted or swapped.
  const c0 = await centre(C);
  await down(c0);
  await glide(c0, [c0[0] - 40, c0[1] + 10], 5, 20);
  await sleep(450);
  const liftedDuringPan = await page.locator('[data-lifted]').count();
  await up();
  await sleep(700);
  const c1 = await centre(C);
  check(Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) > 30 && liftedDuringPan === 0 && swaps() === 0, `a quick drag pans the map (boulder moved ${Math.round(c1[0] - c0[0])},${Math.round(c1[1] - c0[1])} px), lifts nothing, swaps nothing`);
  check((await page.locator('[data-grade-panel]').count()) === 0, 'and opens no panel');
  await shot('3-panned');

  // 2b. Hold 400 ms and let go in place: it lifts with no ring on a neighbour, and goes back without a write or a panel.
  const h0 = await centre(A);
  await down(h0);
  await sleep(400);
  const liftedInPlace = (await chip(A).getAttribute('data-lifted')) != null;
  const ringsInPlace = await page.locator('[data-lift-over]').count();
  await up();
  await sleep(700);
  const h1 = await centre(A);
  check(liftedInPlace && ringsInPlace === 0 && swaps() === 0 && Math.hypot(h1[0] - h0[0], h1[1] - h0[1]) < 1 && (await page.locator('[data-grade-panel]').count()) === 0, `held and let go in place: lifted, no ring, no swap, back in place (off by ${Math.hypot(h1[0] - h0[0], h1[1] - h0[1]).toFixed(1)} px), no panel`);

  // 3. A press that drifts 7 px and holds: it lifts and the map stays where it is.
  const [pa, pb] = [await centre(A), await centre(B)];
  await down(pa);
  await glide(pa, [pa[0] + 5, pa[1] + 5], 2, 30);
  await sleep(400);
  const pb1 = await centre(B);
  check((await chip(A).getAttribute('data-lifted')) != null && Math.hypot(pb1[0] - pb[0], pb1[1] - pb[1]) < 1, `a 7 px drift then a hold lifts the boulder, the map still (moved ${(pb1[0] - pb[0]).toFixed(1)},${(pb1[1] - pb[1]).toFixed(1)})`);
  const at = [pa[0] + 5, pa[1] + 5];

  // 4. Carried to the edge, the map slides along and the boulder stays under the finger.
  const edge = [viewport.width - 14, at[1]];
  await glide(at, edge, 8, 16);
  const before = await centre(C);
  await sleep(500);
  const after = await centre(C);
  const held = await centre(A);
  check(after[0] < before[0] - 20 && Math.hypot(held[0] - edge[0], held[1] - edge[1]) < 6, `at the edge the map slides (${Math.round(after[0] - before[0])} px) and the boulder stays under the finger (off by ${Math.hypot(held[0] - edge[0], held[1] - edge[1]).toFixed(1)} px)`);
  await shot('4-edge');
  // Let go on nothing: nothing swaps.
  await glide(edge, [edge[0] - 60, edge[1] + 120], 6, 16);
  await up();
  await sleep(900);
  check(swaps() === 0 && (await page.locator('[data-lifted]').count()) === 0 && (await page.locator('[data-grade-panel]').count()) === 0, 'let go on nothing: it goes back, nothing swaps, no panel');

  // 5. Hold, drag onto the next boulder, let go: the two trade grade, colour and finished in one write. (The edge slide
  // took the wall off screen: open it again.)
  await page.reload();
  await page.waitForSelector('[data-map-board]', { timeout: 30000 });
  await sleep(1500);
  await page.locator(`[data-setter-label="${WALL}"]`).click();
  await sleep(1400);
  const faceA = await face(A);
  const faceB = await face(B);
  const [qa, qb] = [await centre(A), await centre(B)];
  await down(qa);
  await sleep(400);
  await glide(qa, qb, 6, 20);
  await sleep(150);
  check((await chip(B).getAttribute('data-lift-over')) != null, 'the boulder under the lifted one shows the dashed ring');
  await shot('5-lifted');
  await page.screenshot({ path: `${OUT}/task7-${name}-5b-ring.jpg`, type: 'jpeg', quality: 90, clip: { x: qb[0] - 45, y: qb[1] - 35, width: 90, height: 70 } });
  await up();
  await sleep(40);
  const flips = await page.locator('.vekt-flip').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-spot')}@${e.style.getPropertyValue('--fx')},${e.style.getPropertyValue('--fy')}`));
  check(flips.length === 2, `the two slide into each other's places: ${flips.join(' ')}`);
  await sleep(210);
  await shot('6-flip');
  await sleep(1500);
  const [ca, cb] = [climb(0, 0), climb(0, 1)];
  check(swaps() === 1 && (await face(A)) === faceB && (await face(B)) === faceA, `dropped: one swap write; ${A} ${faceA} -> ${await face(A)}, ${B} ${faceB} -> ${await face(B)}`);
  check(ca.grade === 5 && cb.grade === 3 && ca.status === 1 && cb.status === 5 && ca.version === 2 && cb.version === 2, `server: V${ca.grade} status ${ca.status} v${ca.version} / V${cb.grade} status ${cb.status} v${cb.version}`);
  check((await page.locator('[data-grade-panel]').count()) === 0, 'the drop opens no panel');
  await shot('7-swapped');

  // 6. Someone else changes the boulder underneath while it is being dropped on: the swap is refused, both chips shake
  // (no slide), and both show what the server has, with no words.
  const [ra, rb] = [await centre(A), await centre(B)];
  await down(ra);
  await sleep(400);
  await glide(ra, rb, 6, 20);
  await sleep(100);
  const theirs = climb(0, 1);
  Object.assign(theirs, { grade: 2, version: theirs.version + 1 });
  // Every word on the page outside the boulders' own labels.
  const words = () => page.evaluate(() => [...document.body.querySelectorAll('*')].filter((e) => e.childElementCount === 0 && !e.closest('[data-spot]') && e.textContent.trim()).map((e) => e.textContent.trim()).join('|'));
  const text0 = await words();
  await up();
  let anims = [];
  for (let i = 0; i < 12 && !(anims.length === 2 && anims.every((x) => x === 'vekt-shake')); i++) {
    await sleep(30);
    anims = await Promise.all([A, B].map((k) => chip(k).evaluate((e) => getComputedStyle(e).animationName)));
  }
  check(swaps() === 2 && anims.every((x) => x === 'vekt-shake'), `a stale swap goes out, is refused and both chips shake: ${anims.join(', ')}`);
  await shot('8-refused');
  await sleep(1500);
  const [sa, sb] = [climb(0, 0), climb(0, 1)];
  check((await face(A)) === `${sa.grade}/Blue/open` && (await face(B)) === `${sb.grade}/Red/done` && sb.grade === 2, `then both show the server's boulders: ${A}=${await face(A)} ${B}=${await face(B)}`);
  const text1 = await words();
  check(text1 === text0, `and nothing is written on the page${text1 === text0 ? '' : `: ${text1.replace(text0, '')}`}`);

  say(`writes: ${io.log.join(' | ') || 'none'}`);
  check(errors.length === 0, `console errors: ${errors.join(' | ') || 'none'}`);
  await ctx.close();
}

await run('phone', { width: 390, height: 844 }, true);
await run('desktop', { width: 1440, height: 900 }, false);
await b.close();
console.log(failures ? `${failures} FAILED` : 'all ok');
process.exit(failures ? 1 : 0);
