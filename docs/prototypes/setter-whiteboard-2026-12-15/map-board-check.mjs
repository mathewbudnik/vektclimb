// Click-through of the map board against the stateful mock (map-board-mock.mjs), signed in by the mock only, every
// unanswered write aborted. Takes four spots on Zone 11, paints them so a red sits next to an orange (the warm note),
// swaps two, then the same on a desktop window. Screenshots go to OUT (default: this folder's check/).
// Run: node docs/prototypes/setter-whiteboard-2026-12-15/map-board-check.mjs  (needs the app on BASE, default :5187)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { TODAY, boardState, installMapBoardApi } from './map-board-mock.mjs';

const HERE = new URL('.', import.meta.url).pathname;
const pw = createRequire(`${HERE}../../../package.json`)('playwright');
const BASE = process.env.BASE ?? 'http://localhost:5187';
const OUT = process.env.OUT ?? `${HERE}check`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const expect = (ok, what) => (ok ? console.log(`  ok   ${what}`) : (failures.push(what), console.log(`  FAIL ${what}`)));

async function run(name, viewport) {
  console.log(`\n${name} ${viewport.width}x${viewport.height}`);
  const b = await pw.chromium.launch();
  const page = await (await b.newContext({ viewport, deviceScaleFactor: 2 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const io = { missed: [], log: [], aborted: [] };
  await installMapBoardApi(page, boardState(), io);
  await page.goto(`${BASE}/setter/sst/day/${TODAY}`);
  await page.waitForSelector('[data-map-board] [data-spot]', { timeout: 30000 });
  await sleep(1500);
  const shot = async (n) => {
    await sleep(450);
    await page.screenshot({ path: `${OUT}/${name}-${n}.jpg`, type: 'jpeg', quality: 84 });
  };
  const tap = async (sel) => {
    const box = await page.locator(sel).first().boundingBox();
    if (!box) throw new Error(`nothing at ${sel}`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await sleep(500);
  };
  const dock = () => page.locator('[data-dock]').textContent();
  const W = 'sst-w4498';
  const mine = (pos) => `[data-spot="${W}|1|${pos}"]`;

  expect((await page.locator('[data-spot]').count()) === 60, 'five zones lit with twelve spots each');
  expect((await page.locator('[data-initials] [data-setter]').count()) >= 10, 'ten or more setters show by initials at the zone names');
  expect((await dock()) === 'Tap a zone’s name to take four spots', 'the dock asks for a zone');
  await shot('1-today');

  await tap(`[data-setter-label="${W}"]`);
  await page.waitForSelector(`${mine(3)}[data-spot-mine]`);
  expect((await page.locator('[data-spot-mine][data-spot-open]').count()) === 4, 'tapping Zone 11’s name takes four empty spots');
  expect(io.log.includes(`POST /sets/mb-set-${W}/stretches/1/claim`), 'the take is a stretch claim');
  await sleep(2800);
  expect((await dock()) === 'Tap one of your spots to give it a grade and colour', 'the dock moves on to painting');
  await shot('2-taken');

  const paint = async (pos, grade, colour) => {
    if (!(await page.locator(`${mine(pos)}[data-spot-selected]`).count())) await tap(mine(pos));
    await page.locator(`[data-tray-grade="${grade}"]`).click();
    await page.locator(`[data-tray-colour="${colour}"]`).click();
    await page.waitForSelector(`${mine(pos)}[data-spot-grade="${grade}"][data-spot-colour="${colour}"]`);
  };
  await tap(mine(0));
  expect(await page.locator('[data-tray]').isVisible(), 'tapping your spot opens the tray');
  await page.locator('[data-tray-grade="10"]').click();
  await shot('3-tray');
  await page.locator('[data-tray-colour="Red"]').click();
  await page.waitForSelector(`${mine(0)}[data-spot-grade="10"][data-spot-colour="Red"]`);
  await shot('4-painted');
  await paint(1, 6, 'Orange');
  await paint(2, 4, 'Blue');
  await paint(3, 1, 'Green');
  await tap(mine(3)); // let go of it
  expect((await page.locator(`${mine(0)}[data-spot-warm]`).count()) === 1 && (await page.locator(`${mine(1)}[data-spot-warm]`).count()) === 1, 'red next to orange gets the amber dot on both');
  expect((await dock()) === 'Orange next to red: both warm', 'the dock says why');
  expect(io.log.some((l) => l.endsWith('/take')) && io.log.some((l) => l.endsWith('/pair')), 'painting takes a slot of the plan and pairs it');
  await shot('5-warm');

  await tap(mine(1));
  await shot('6-selected');
  await tap(mine(2));
  await page.waitForSelector(`${mine(1)}[data-spot-colour="Blue"]`);
  expect((await page.locator(`${mine(2)}[data-spot-colour="Orange"][data-spot-grade="6"]`).count()) === 1, 'tap-tap swaps two of yours, grade and colour together');
  expect(!(await page.locator('[data-spot-warm]').count()) || !(await page.locator(`${mine(0)}[data-spot-warm]`).count()), 'the warm pair is gone once they are apart');
  await shot('7-swapped');

  // A second four on the same zone, then a swap across the two stretches (grade, then colour, on fresh versions).
  const other = (pos) => `[data-spot="${W}|2|${pos}"]`;
  await tap(`[data-setter-label="${W}"]`);
  await page.waitForSelector(`${other(0)}[data-spot-mine]`);
  expect(io.log.includes(`POST /sets/mb-set-${W}/stretches/2/claim`), 'a second tap on the name takes the next four');
  await tap(other(0));
  await page.locator('[data-tray-grade="8"]').click();
  await page.locator('[data-tray-colour="Purple"]').click();
  await page.waitForSelector(`${other(0)}[data-spot-grade="8"][data-spot-colour="Purple"]`);
  if (await page.locator(`${other(0)}[data-spot-selected]`).count()) await tap(other(0));
  const swapsBefore = io.log.filter((l) => l.endsWith('/climbs/swap')).length;
  await tap(mine(0));
  await tap(other(0));
  await page.waitForSelector(`${other(0)}[data-spot-grade="10"][data-spot-colour="Red"]`);
  expect((await page.locator(`${mine(0)}[data-spot-grade="8"][data-spot-colour="Purple"]`).count()) === 1, 'a swap across your two stretches moves grade and colour together');
  expect(io.log.filter((l) => l.endsWith('/climbs/swap')).length - swapsBefore === 2, 'as two swap calls, both accepted');
  await shot('8-across');

  // Someone else's spot and a full zone: nothing is written.
  const before = io.log.length;
  await tap(`[data-spot="${W}|0|0"]`);
  expect((await dock()) === 'Leah Ortiz’s spot', 'someone else’s spot only says whose it is');
  expect(io.log.length === before, 'and writes nothing');

  expect(io.aborted.length === 0, `no write left unanswered (${io.aborted.join(', ')})`);
  const real = errors.filter((e) => !/status of 404/.test(e));
  expect(real.length === 0, `no console errors (${real.slice(0, 3).join(' | ')})`);
  if (io.missed.length) console.log('  missed GETs (404):', [...new Set(io.missed)].join(', '));
  await b.close();
}

await run('phone', { width: 390, height: 844 });
await run('desktop', { width: 1440, height: 900 });
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
