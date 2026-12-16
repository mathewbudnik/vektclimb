// Click-through of round 7 (four ways to give a boulder a grade and a colour) at phone width. Shots go to r7/shots/.
// Run from the repo root: node docs/prototypes/setter-day-flow-2026-12-15/r7/check.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';

const HERE = new URL('.', import.meta.url).pathname;
const pw = createRequire(`${HERE}../../../../package.json`)('playwright');
const OUT = `${HERE}shots`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const expect = (ok, what) => (ok ? console.log(`  ok   ${what}`) : (failures.push(what), console.log(`  FAIL ${what}`)));
const H10 = 'sst-w4496';

const b = await pw.chromium.launch();
for (const dir of ['a', 'b', 'c', 'd']) {
  console.log(`-- ${dir}`);
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/fonts\.g/.test(m.text()) && errors.push(m.text()));
  const phone = page.locator('#phone');
  const shot = async (n) => { await sleep(700); await phone.screenshot({ path: `${OUT}/${dir}-${n}.png` }); };
  const tap = async (sel) => { await sleep(150); const box = await page.locator(sel).first().boundingBox(); if (!box) throw new Error(`${dir}: nothing at ${sel}`); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(650); };
  const at = (i) => page.locator(`svg [data-spot="${H10}:${i}"]`).evaluate((e) => ({ g: e.dataset.g ?? null, c: e.dataset.c ?? null, done: e.hasAttribute('data-done') }));
  const mine = () => page.evaluate((w) => [...document.querySelectorAll(`svg [data-spot^="${w}:"][data-mine]`)].map((e) => +e.dataset.spot.split(':')[1]), H10);
  await page.goto(`file://${HERE}index.html#${dir}`); await sleep(900);
  await tap(`[data-pin="${H10}"]`); await tap(`[data-sec="${H10}:0"]`);
  const my = await mine();
  await shot('1-taken');
  if (dir === 'a') {
    await tap('#bank [data-c="purple"]'); await tap('#bank [data-g="4"]'); await shot('2-brush');
    for (const i of my.slice(0, 3)) await tap(`svg [data-spot="${H10}:${i}"]`);
    const r = await Promise.all(my.slice(0, 3).map(at)); expect(r.every((x) => x.g === '4' && x.c === 'purple'), `a: one brush painted three boulders (${JSON.stringify(r)})`);
    await tap('#bank [data-g="4"]'); await tap('#bank [data-c="green"]'); await tap(`svg [data-spot="${H10}:${my[0]}"]`);
    const x = await at(my[0]); expect(x.g === '4' && x.c === 'green', `a: a colour-only brush keeps the grade (${JSON.stringify(x)})`);
    await tap('#bank [data-brushdone]'); await tap(`svg [data-spot="${H10}:${my[1]}"]`); expect((await at(my[1])).done, 'a: the Finished brush ticks a boulder');
    await shot('3-painted');
  } else if (dir === 'b') {
    expect(await page.locator('#bank .card').count() === my.length, `b: one card per boulder of your section (${my.length})`);
    await tap('#bank [data-c="purple"]'); await tap('#bank [data-c="blue"]'); await shot('2-coloured');
    const r = await Promise.all(my.slice(0, 2).map(at)); expect(r.every((x) => x.g != null) && r[0].c === 'purple' && r[1].c === 'blue', `b: a colour tap keeps the whiteboard grade and moves on (${JSON.stringify(r)})`);
    await tap(`#bank [data-card="${H10}:${my[0]}"]`); await tap('#bank [data-g="6"]'); expect((await at(my[0])).g === '6', 'b: a grade tap changes it');
    await shot('3-changed');
  } else if (dir === 'c') {
    await sleep(800); const pop = await page.locator('#bank.pop').boundingBox(), f = await page.locator(`svg [data-spot="${H10}:${my[0]}"] .face`).boundingBox();
    expect(pop && Math.abs(pop.x + pop.width / 2 - (f.x + f.width / 2)) < 200 && (pop.y + pop.height < f.y || pop.y > f.y + f.height), `c: the card sits beside the boulder, not over it (${JSON.stringify([pop, f])})`);
    expect(await page.locator('#bank .k.big').count() === 3, 'c: three grades to pick from');
    const g = await page.locator('#bank .k.big').nth(1).getAttribute('data-g');
    await tap('#bank .k.big >> nth=1'); await shot('2-grade'); await tap('#bank [data-c="orange"]');
    const x = await at(my[0]); expect(x.g === g && x.c === 'orange', `c: grade and colour from the card (${JSON.stringify(x)})`);
    await tap('#bank [data-more]'); await shot('3-every-grade'); await tap('#bank [data-g="11"]'); expect((await at(my[1])).g === '11', 'c: ··· reaches V11');
  } else {
    for (const c of ['purple', 'blue', 'yellow']) await tap(`#bank [data-c="${c}"]`);
    const r = await Promise.all(my.slice(0, 3).map(at)); expect(r.map((x) => x.c).join() === 'purple,blue,yellow' && r.every((x) => x.g == null), `d: colours go up first, one tap each (${JSON.stringify(r)})`);
    await shot('2-colours');
    await tap(`svg [data-spot="${H10}:${my[0]}"]`); await shot('3-finish-as'); await tap('#bank [data-g="5"]');
    const x = await at(my[0]); expect(x.g === '5' && x.done, `d: a grade finishes it in one tap (${JSON.stringify(x)})`);
  }
  expect(errors.length === 0, `${dir}: no console errors (${errors.join(' | ')})`);
}
await b.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
