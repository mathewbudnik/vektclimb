// Click-through of the setting-day mock (everything on the map) at phone width, plus two desktop shots.
// Run from the repo root: node docs/prototypes/setter-day-flow-2026-12-15/check.mjs   (shots go to OUT, default shots/)
import fs from 'node:fs';
import { createRequire } from 'node:module';

const HERE = new URL('.', import.meta.url).pathname;
const pw = createRequire(`${HERE}../../../package.json`)('playwright');
const OUT = process.env.OUT ?? `${HERE}shots`;
fs.mkdirSync(OUT, { recursive: true });
const URL0 = `file://${HERE}index.html`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const expect = (ok, what) => (ok ? console.log(`  ok   ${what}`) : (failures.push(what), console.log(`  FAIL ${what}`)));

const b = await pw.chromium.launch();
const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/fonts\.g/.test(m.text()) && errors.push(m.text()));
const phone = page.locator('#phone');
const shot = async (n) => { await sleep(700); await phone.screenshot({ path: `${OUT}/${n}.png` }); };
const tap = async (sel) => { await sleep(150); const box = await page.locator(sel).first().boundingBox(); if (!box) throw new Error(`nothing at ${sel}`); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(650); };
const text = () => phone.innerText();
// no sheet, no list of rows, ever; and no two marks on top of each other
const clean = async (where) => {
  expect((await page.locator('.sheet, [role=dialog], .rowz, ul, ol').filter({ has: page.locator('xpath=ancestor::*[@id="phone"]') }).count()) === 0 && (await phone.locator('.sheet, [role=dialog], ul, ol').count()) === 0, `${where}: no sheet or list`);
  const boxes = await phone.locator('svg [data-spot] .face, svg [data-old] rect').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]));
  let hit = 0; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, c] = [boxes[i], boxes[j]]; if (a[0] < c[2] - 0.5 && c[0] < a[2] - 0.5 && a[1] < c[3] - 0.5 && c[1] < a[3] - 0.5) hit++; }
  expect(hit === 0, `${where}: no marks overlap (${boxes.length} marks)`);
  // every mark on screen, clear of the glass
  const glass = await phone.locator('.gl, .panel').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]));
  const ph = await phone.boundingBox(); let off = 0, under = 0;
  for (const m of boxes) { if (m[0] < ph.x + 8 || m[2] > ph.x + ph.width - 8 || m[1] < ph.y + 8 || m[3] > ph.y + ph.height - 8) off++; if (glass.some((g) => m[0] < g[2] && g[0] < m[2] && m[1] < g[3] && g[1] < m[3])) under++; }
  expect(off === 0 && under === 0, `${where}: every mark on screen and clear of the glass (${off} off, ${under} under)`);
};

// Strip
await page.goto(URL0); await sleep(800);
expect(/Strip 3 walls · 34 climbs/.test(await text()), 'the three oldest walls are picked for 8 setters');
await shot('01-strip');
const cw = await page.locator('svg [data-wall="sst-w4502"] path').last().boundingBox();
await page.mouse.click(cw.x + cw.width / 2, cw.y + cw.height / 2 + 10); await sleep(600);
expect(/Strip 4 walls · 42 climbs/.test(await text()), 'tapping a wall on the map adds it');
await tap('svg [data-wall="sst-w4502"]');
await clean('strip');
await tap('[data-strip]');
expect(/34 spots open/.test(await text()), 'strip opens the spots');
await shot('02-set-gym');
for (const id of ['sst-w4495', 'sst-w4496', 'sst-w4504']) { await tap(`[data-pin="${id}"]`); await clean(`zone ${id}`); await tap('[data-back]'); }

// Set
await tap('[data-pin="sst-w4496"]');
await shot('03-zone');
await tap('[data-take]');
const mine = await phone.locator('svg [data-spot]').evaluateAll((els) => els.map((e) => e.dataset.spot));
const yours = (await page.evaluate(() => 0)) ?? 0;
await tap('[data-spot="sst-w4496:6"]');
expect(await page.locator('.sws').isVisible(), 'tapping your spot opens grades and colours in the bank');
await shot('04-picking');
await tap('[data-g="9"]');
await tap('[data-c="green"]');
await tap('[data-spot="sst-w4496:7"]'); await tap('[data-g="4"]'); await tap('[data-c="red"]');
await shot('05-set-two');
const a = await page.locator('[data-spot="sst-w4496:6"] .face').boundingBox(), z = await page.locator('[data-spot="sst-w4496:8"] .face').boundingBox();
await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await sleep(650);
await shot('06-hold');
await page.mouse.move(a.x + a.width / 2 + 9, a.y + a.height / 2, { steps: 3 }); await page.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 8 });
await page.mouse.up(); await sleep(500);
expect((await page.locator('[data-spot="sst-w4496:8"] text').textContent()) === 'V9', 'hold and slide moves the boulder');
await shot('07-moved');
await tap('[data-back]');
// pan the map
const before = await page.locator('#map').getAttribute('viewBox');
await page.mouse.move(200, 500); await page.mouse.down(); await page.mouse.move(120, 460, { steps: 6 }); await page.mouse.up(); await sleep(300);
expect(before !== (await page.locator('#map').getAttribute('viewBox')), 'dragging the map pans it');
const w0 = (await page.locator('#map').getAttribute('viewBox')).split(' ')[2];
await page.mouse.move(200, 400); await page.mouse.wheel(0, -300); await sleep(300);
expect(w0 !== (await page.locator('#map').getAttribute('viewBox')).split(' ')[2], 'scrolling zooms the map');
await tap('[data-mode="check"]'); await tap('[data-mode="set"]');
// fill-in on a live wall
await tap('svg [data-wall="sst-w4498"]');
await tap('[data-fill]'); await tap('[data-c="blue"]');
await clean('fill-in');
await shot('08-fill-in');
await tap('[data-back]');

// Check
await tap('[data-mode="check"]');
await shot('09-check-gym');
expect(/Publish \d+/.test(await text()), 'Publish shows how many are ticked');
await tap('[data-pin="sst-w4495"]');
await clean('check zone');
await shot('10-check-zone');
await tap('[data-tickall]');
await tap('[data-back]');
await tap('[data-publish]');
expect(/held back/.test(await text()), 'publishing says what is held back');
await shot('11-published');
expect(errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);

// desktop
const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
d.on('pageerror', (e) => errors.push(String(e)));
await d.goto(`${URL0}#set`); await sleep(900); await d.screenshot({ path: `${OUT}/12-desktop-set.png` });
await d.goto(`${URL0}#check`); await d.reload(); await sleep(900); await d.screenshot({ path: `${OUT}/13-desktop-check.png` });
expect(errors.length === 0, 'no console errors on desktop');
await b.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
