// Click-through of the setting-day flow mock at phone width; screenshots to OUT (default: shots/ next to this file).
// Run: node docs/prototypes/setter-day-flow-2026-12-15/check.mjs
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
const shot = async (n) => { await sleep(650); await phone.screenshot({ path: `${OUT}/${n}.png` }); };
const tap = async (sel, nth = 0) => { const l = page.locator(sel); const box = await (nth < 0 ? l.last() : l.nth(nth)).boundingBox(); if (!box) throw new Error(`nothing at ${sel}`); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(350); };
const text = () => phone.innerText();
const go = async (s) => { await page.goto(`${URL0}#${s}`); await page.reload(); await sleep(700); };

// Morning
await go('morning');
await shot('01-morning-gym');
await tap('[data-openstrip]');
expect((await page.locator('.rowz .ck.on').count()) === 3, 'three oldest zones are ticked for a crew of 8');
expect(/Strip 3 zones · 34 climbs/.test(await text()), 'the strip button says zones and climbs');
await shot('02-morning-strip-sheet');
await tap('[data-stripall]');
await sleep(400);
expect((await page.locator('svg g[data-wall] text').count()) >= 3, 'stripped zones show as numbered pins');
await shot('03-morning-stripped');

// Setting
await go('setting');
await shot('04-setting-today');
await tap('svg g[data-wall="sst-w4496"]', -1);
await shot('05-setting-zone10');
await tap('[data-take]');
const mine = page.locator('[data-spot^="sst-w4496:8"]');
await tap('[data-spot="sst-w4496:8"]');
expect(await page.locator('.gr').isVisible(), 'tapping your spot opens the tray');
expect((await page.locator('.gr button b').count()) > 0, 'the tray shows what the bank still needs');
await shot('06-setting-tray');
await tap('[data-g="9"]');
await tap('[data-c="green"]');
await tap('[data-spot="sst-w4496:9"]');
await tap('[data-g="4"]');
await shot('07-setting-tray-picked');
await tap('[data-c="red"]');
// hold then slide
const a = await page.locator('[data-spot="sst-w4496:8"]').boundingBox();
const z = await page.locator('[data-spot="sst-w4496:10"]').boundingBox();
await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
await page.mouse.down();
await sleep(650);
await shot('08-setting-hold');
await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2, { steps: 3 });
await page.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 8 });
await shot('09-setting-slide');
await page.mouse.up();
await sleep(300);
expect((await page.locator('[data-spot="sst-w4496:10"] text').textContent()) === 'V9', 'hold and slide moves the boulder');
await shot('10-setting-moved');
// fill-in on a live wall
await page.mouse.click(30, 300); await sleep(300);
await tap('[data-back]').catch(() => {});
await tap('svg g[data-wall="sst-w4498"]');
await shot('11-setting-live-zone');
await tap('[data-fill]');
await tap('[data-c="blue"]');
await shot('12-setting-fill-in');
await tap('[data-bank]');
await shot('13-setting-bank');

// End of day
await go('end');
await tap('[data-day]');
await shot('14-end-check');
expect(/Not ticked off/.test(await text()), 'the check lists what is not ticked off');
await tap('[data-tickzone]');
await page.locator('.sheet').evaluate((s) => (s.scrollTop = s.scrollHeight));
await shot('15-end-ticked');
await tap('[data-publish]');
expect(/Held back/.test(await text()), 'publishing lists what was held back');
await shot('16-end-published');

expect(errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
await b.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
