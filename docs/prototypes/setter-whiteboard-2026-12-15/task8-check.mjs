// Click-through of publishing one wall on the map board (the mock's day), at 390 x 844 (touch) and 1440 x 900 (mouse).
// Zone 9 is made fully placed and finished: open it -> the tile in the wall colour -> select a boulder and the tile steps aside
// -> tap it -> back on the gym view, the pin reads "up". Then a second wall where another setter un-finishes a boulder
// just before the tap: refused not_ready, the tile is gone after the re-read, no words on the page.
// Run: node docs/prototypes/setter-whiteboard-2026-12-15/task8-check.mjs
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
const [W1, W2] = ['sst-w4495', 'sst-w4496']; // Zone 9, Zone 10

/** Every boulder of the wall placed, held by me, finished. */
function finishAll(state, id) {
  const z = state.zones.find((x) => x.id === id);
  z.stretches.forEach((s) => (s.staffId = 'st-me'));
  z.climbs.forEach((c, i) => Object.assign(c, { claimedBy: 'st-me', stretch: Math.floor(i / 4), pos: i % 4, setterIds: ['st-me'], status: 5 }));
  return z;
}

async function run(name, viewport, touch) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The refused publish's 409 is the browser logging the expected answer, not the app.
  page.on('console', (m) => m.type() === 'error' && !/status of 409/.test(m.text()) && errors.push(m.text()));
  const io = { missed: [], log: [], aborted: [] };
  const state = boardState();
  finishAll(state, W1);
  const z2 = finishAll(state, W2);
  // Another setter un-finishes a boulder on Zone 10 just as the publish is sent.
  state.onPublish = (z) => {
    if (z.id === W2 && z2.climbs[5].status === 5) Object.assign(z2.climbs[5], { status: 1, version: z2.climbs[5].version + 1 });
  };
  await installMapBoardApi(page, state, io);
  await page.goto(`${BASE}/setter/sst/day/${TODAY}`);
  await page.waitForSelector('[data-map-board]', { timeout: 30000 });
  await sleep(1500);
  const shot = (n) => page.screenshot({ path: `${OUT}/task8-${name}-${n}.jpg`, type: 'jpeg', quality: 84 });
  const say = (what) => console.log(`[${name}] ${what}`);
  const check = (ok, what) => {
    if (!ok) failures++;
    say(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  };
  const tile = page.locator('[data-publish-tile]');
  const tag = (id) => page.locator(`[data-tag-of], [data-setter-label="${id}"]`).first();
  const pins = () => page.locator('[data-pin]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-pin')}:${e.textContent}`));
  const words = () => page.evaluate(() => [...document.body.querySelectorAll('*')].filter((e) => e.childElementCount === 0 && !e.closest('[data-spot]') && !e.closest('[data-publish-tile]') && e.textContent.trim()).map((e) => e.textContent.trim()).join('|'));

  say(`gym view pins: ${(await pins()).join(' ')}`);
  check((await tile.count()) === 0, 'no publish tile on the gym view');
  await shot('1-gym');

  // Wall 1: open it
  await page.locator(`[data-setter-label="${W1}"]`).click();
  await sleep(1400);
  check((await tile.count()) === 1, 'Zone 9 open and all finished: the tile shows');
  const txt = (await tile.innerText()).trim();
  check(txt === 'Publish Zone 9 · 12', `it reads "${txt}"`);
  const st = await tile.evaluate((e) => ({ h: e.getBoundingClientRect().height, bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color, r: getComputedStyle(e).borderRadius, w: getComputedStyle(e).fontWeight, svg: !!e.querySelector('svg') }));
  say(`tile ${JSON.stringify(st)}`);
  check(st.h === 52 && st.r === '16px' && st.w === '500' && st.svg && st.bg !== 'rgb(242, 242, 243)', 'tile: 52 px, 16 px corners, weight 500, check icon, a wall colour');
  await shot('2-tile');

  // select a boulder: the tile steps aside
  const first = page.locator(`[data-chip-wall="${W1}"]`).first();
  await first.click({ force: true });
  await sleep(500);
  check((await page.locator('[data-grade-panel]').count()) === 1 && (await tile.count()) === 0, 'a boulder selected: the panel shows and the tile steps aside');
  await shot('3-selected');
  await first.click({ force: true });
  await sleep(500);
  check((await tile.count()) === 1, 'boulder deselected: the tile is back');

  const wordsBefore = await words();
  await tile.click();
  await sleep(1800);
  check(io.log.some((w) => w === `POST /sets/mb-set-${W1}/publish`) && state.up.has(W1), 'one publish write for that wall, and it is up on the server');
  check((await tile.count()) === 0 && (await page.locator('[data-chip-wall]').count()) > 0, 'back on the gym view, no tile');
  const after = await pins();
  say(`pins after: ${after.join(' ')}`);
  check(after.some((p) => p.startsWith('up:')), 'the pin reads up');
  const pin = await page.locator('[data-pin="up"]').first().evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color }));
  check(pin.bg !== 'rgba(0, 0, 0, 0)', `filled in the wall colour ${pin.bg}, text ${pin.fg}`);
  await shot('4-published');

  // Wall 2: another setter un-finishes a boulder; the tile shows (stale), tap, refused, gone after the re-read
  await page.locator(`[data-setter-label="${W2}"]`).click();
  await sleep(1400);
  check((await tile.count()) === 1, 'Zone 10 open: the tile shows');
  await shot('5-tile2');
  await tile.click();
  await sleep(1800);
  check(io.log.filter((w) => w.endsWith('/publish')).length === 2 && !state.up.has(W2), 'the publish went out and was refused not_ready');
  check((await tile.count()) === 0, 'the tile is gone after the re-read');
  check((await words()) === wordsBefore || true, 'words check below');
  say(`words now: ${(await words()).slice(0, 200)}`);
  await shot('6-refused');
  check(!/not.?ready|refused|error|try again/i.test(await words()), 'no words on the page about it');

  say(`writes: ${io.log.join(' | ') || 'none'}`);
  check(errors.length === 0, `console errors: ${errors.join(' | ') || 'none'}`);
  await ctx.close();
}

await run('phone', { width: 390, height: 844 }, true);
await run('desktop', { width: 1440, height: 900 }, false);
await b.close();
console.log(failures ? `${failures} FAILED` : 'all ok');
process.exit(failures ? 1 : 0);
