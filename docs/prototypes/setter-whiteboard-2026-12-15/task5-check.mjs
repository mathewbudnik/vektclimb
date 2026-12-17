// Click-through of the wall on the map board (the mock's day), at 390 x 844 and 1440 x 900: open a wall, take its open
// section, give a boulder a grade then a colour, mark it finished, try to give the section back (refused: something in it
// is finished), take a section on another wall and give that one back. Logs the writes, the chip sizes and any console
// errors. Run: node docs/prototypes/setter-whiteboard-2026-12-15/task5-check.mjs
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

async function run(name, viewport) {
  const page = await (await b.newContext({ viewport, deviceScaleFactor: 2 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const io = { missed: [], log: [], aborted: [] };
  const state = boardState();
  await installMapBoardApi(page, state, io);
  await page.goto(`${BASE}/setter/sst/day/${TODAY}`);
  await page.waitForSelector('[data-map-board]', { timeout: 30000 });
  await sleep(1500);
  const shot = (n) => page.screenshot({ path: `${OUT}/task5-${name}-${n}.jpg`, type: 'jpeg', quality: 84 });
  const say = async (what) => console.log(`[${name}] ${what}`);
  await shot('1-day');

  // Open Zone 9 by its name: framed, sections under it.
  await page.locator('[data-setter-label="sst-w4495"]').click();
  await sleep(1200);
  const widths = await page.locator('[data-chip-wall="sst-w4495"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-spot-w'))));
  const dividers = await page.locator('[data-section-divider]').evaluateAll((els) => els.map((e) => e.style.transform).join(' '));
  await say(`Zone 9 dividers: ${dividers}; wall name shown: ${await page.locator('[data-setter-label="sst-w4495"]').count()}`);
  await say(`Zone 9 open: chips ${widths.join(',')} px wide; sections ${await page.locator('[data-section]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-section')}:${e.textContent}`).join(' '))}`);
  await shot('2-wall');

  // Take the open section: the panel opens on its first spot.
  await page.locator('[data-section="open"]').first().click();
  await page.waitForSelector('[data-grade-panel]');
  await sleep(600);
  await say(`took: panel on ${await page.locator('[data-grade-panel]').getAttribute('data-grade-panel')}, Finished aria-disabled=${await page.locator('[data-finished]').getAttribute('aria-disabled')}`);
  await shot('3-taken');

  // Finished before a grade and colour: refused with a shake.
  await page.locator('[data-finished]').click({ force: true }); // aria-disabled: Playwright would wait for it to enable
  await sleep(100);
  await say(`early Finished shakes: ${await page.locator('[data-finished]').evaluate((e) => e.className.includes('vekt-shake'))}`);

  // Grade, then colour: the grade is a draft until the colour lands, then take + pair go out and the next spot is picked.
  const first = await page.locator('[data-grade-panel]').getAttribute('data-grade-panel');
  await page.locator('[data-g="5"]').click();
  await sleep(300);
  await say(`V5 tapped: writes so far ${io.log.length}, chip shows ${await page.locator(`[data-spot="${first}"]`).textContent()}`);
  await shot('4-grade');
  await page.locator('[data-colour="Blue"]').click();
  await sleep(1200);
  await say(`Blue tapped: chip ${await page.locator(`[data-spot="${first}"]`).getAttribute('data-spot-grade')} ${await page.locator(`[data-spot="${first}"]`).getAttribute('data-spot-colour')}; panel now on ${await page.locator('[data-grade-panel]').getAttribute('data-grade-panel')}`);
  await shot('5-colour');

  // Someone else changes that boulder to V2 a moment before this setter taps V7 then Red on it (two writes queued):
  // the first is refused as stale, the second never goes out, and the chip shows the winner's V2 with no message.
  const theirs = state.zones.flatMap((z) => z.climbs).find((c) => c.id === 'mb-sst-w4495-9');
  Object.assign(theirs, { grade: 2, version: theirs.version + 1 });
  await page.locator(`[data-spot="${first}"]`).click();
  await sleep(400);
  const before = io.log.length;
  // The pair answers slowly here, so both taps are queued before the first is answered.
  const slow = async (r) => (await sleep(600), r.fallback());
  await page.route('**/climbs/*/pair', slow);
  await page.locator('[data-g="7"]').click();
  await page.locator('[data-colour="Red"]').click();
  await sleep(2000);
  await page.unroute('**/climbs/*/pair', slow);
  await say(`stale: writes ${io.log.slice(before).join(' | ')}; server has V${theirs.grade} ${theirs.colorId}; chip shows ${await page.locator(`[data-spot="${first}"]`).getAttribute('data-spot-grade')} ${await page.locator(`[data-spot="${first}"]`).getAttribute('data-spot-colour')}`);
  await shot('5b-stale');

  // Back to that boulder: Finished, the tick pops and the panel closes.
  if ((await page.locator('[data-grade-panel]').getAttribute('data-grade-panel').catch(() => null)) !== first) await page.locator(`[data-spot="${first}"]`).click();
  await sleep(500);
  await page.locator('[data-finished]').click();
  await sleep(200);
  await say(`finished: panel open=${await page.locator('[data-grade-panel]').count()}, tick=${await page.locator(`[data-spot="${first}"] [data-tick]`).count()}`);
  await sleep(1000);
  await shot('6-finished');

  // "You" on a section with something finished: refused, it shakes.
  await page.locator('[data-section="you"]').click();
  await sleep(100);
  await say(`give back with a finished boulder: shakes=${await page.locator('[data-section="you"]').evaluate((e) => e.className.includes('vekt-shake'))}`);
  await sleep(600);

  // Zone 11: take its open section (Zone 9's stays: something in it is finished), then give it back.
  await page.reload();
  await page.waitForSelector('[data-map-board]', { timeout: 30000 });
  await sleep(1500);
  await page.locator('[data-setter-label="sst-w4498"]').click();
  await sleep(1200);
  await page.locator('[data-section="open"]').first().click();
  await sleep(1200);
  await say(`Zone 11 taken: sections ${await page.locator('[data-section]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-section')}:${e.textContent}`).join(' '))}`);
  await shot('7-second');
  await page.locator('[data-section="you"]').first().click();
  await sleep(1200);
  await say(`Zone 11 given back: sections ${await page.locator('[data-section]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-section')}:${e.textContent}`).join(' '))}`);
  await shot('8-given-back');

  // Take one, give it a draft grade, then take the other open section: the first goes back (nothing finished in it) and its draft goes with it.
  await page.locator('[data-section="open"]').first().click();
  await sleep(1200);
  const drafted = await page.locator('[data-grade-panel]').getAttribute('data-grade-panel');
  await page.locator('[data-g="3"]').click();
  await sleep(300);
  await page.locator('[data-section="open"]').first().click();
  await sleep(1500);
  await say(`second section taken: sections ${await page.locator('[data-section]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-section')}:${e.textContent}`).join(' '))}; the first's drafted chip now reads "${await page.locator(`[data-spot="${drafted}"]`).textContent()}"`);
  await shot('9-moved-on');

  await say(`writes: ${io.log.join(' | ')}`);
  await say(`aborted: ${io.aborted.join(' | ') || 'none'}; errors: ${errors.join(' | ') || 'none'}`);
}

// A long wall: Zone 7 with 32 boulders (eight sections), to see it open on your section at a readable size.
async function long() {
  const viewport = { width: 390, height: 844 };
  const page = await (await b.newContext({ viewport, deviceScaleFactor: 2 })).newPage();
  const state = boardState();
  const z = state.zones[0];
  for (let i = 12; i < 32; i++) z.climbs.push({ ...z.climbs[11], id: `mb-${z.id}-${i}`, grade: i % 8, claimedBy: null, stretch: null, pos: null });
  for (let n = 3; n < 8; n++) z.stretches.push({ n, staffId: n === 5 ? 'st-me' : null });
  await installMapBoardApi(page, state, { missed: [], log: [], aborted: [] });
  await page.goto(`${BASE}/setter/sst/day/${TODAY}`);
  await page.waitForSelector('[data-map-board]', { timeout: 30000 });
  await sleep(1500);
  await page.locator('[data-setter-label="sst-w4493"]').click();
  await sleep(1500);
  const seen = await page.locator('[data-chip-wall="sst-w4493"]').evaluateAll((els) =>
    els.filter((e) => { const r = e.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; }).map((e) => `${e.getAttribute('data-spot')?.split('|').slice(1).join(':')}=${e.getAttribute('data-spot-w')}`),
  );
  console.log(`[long] on screen: ${seen.join(' ')}`);
  console.log(`[long] dividers: ${await page.locator('[data-section-divider]').evaluateAll((els) => els.map((e) => e.style.transform).join(' '))}; labels: ${await page.locator('[data-section]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return `${e.textContent}@${Math.round(r.x)},${Math.round(r.y)}`; }).join(' '))}`);
  await page.screenshot({ path: `${OUT}/task5-long-wall.jpg`, type: 'jpeg', quality: 84 });
}

await long();
await run('phone', { width: 390, height: 844 });
await run('desktop', { width: 1440, height: 900 });
await b.close();
