// Click-through of round 4 (grade buttons, hold-and-drag swap, no toasts) at phone width, as one setter at 7 a.m. and at 3:30 p.m.
// Run from the repo root: node docs/prototypes/setter-day-flow-2026-12-15/r4/check.mjs   (shots go to r4/shots/)
import fs from 'node:fs';
import { createRequire } from 'node:module';

const HERE = new URL('.', import.meta.url).pathname;
const pw = createRequire(`${HERE}../../../../package.json`)('playwright');
const OUT = `${HERE}shots`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const expect = (ok, what) => (ok ? console.log(`  ok   ${what}`) : (failures.push(what), console.log(`  FAIL ${what}`)));
const H10 = 'sst-w4496', H9 = 'sst-w4495';

const b = await pw.chromium.launch();
async function run(dir, w = 390, h = 844) {
  const page = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/fonts\.g/.test(m.text()) && errors.push(m.text()));
  const phone = page.locator('#phone');
  const shot = async (n) => { await sleep(750); await phone.screenshot({ path: `${OUT}/${dir}-${n}.png` }); };
  const tap = async (sel) => { await sleep(150); const box = await page.locator(sel).first().boundingBox(); if (!box) throw new Error(`${dir}: nothing at ${sel}`); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(700); };
  const go = async (hash) => { await page.goto("about:blank"); await page.goto(`file://${HERE}index.html#${hash}`); await sleep(900); };
  // every boulder with a grade shows it; boulders sit one after another with space between; your part of the wall is on screen
  const readable = async (where, one) => {
    const r = await page.evaluate(() => { const p = document.getElementById('phone').getBoundingClientRect(); const ms = [...document.querySelectorAll('[data-spot]')], bx = ms.map((m) => m.querySelector('.face').getBoundingClientRect());
      const graded = ms.filter((m) => m.querySelector('.face').getAttribute('fill') !== 'none' && !/rgb\(255 255 255/.test(m.querySelector('.face').getAttribute('fill')));
      const mine = [...document.querySelectorAll('[data-mine] .face')].map((f) => f.getBoundingClientRect());
      const w0 = Math.min(...bx.map((b) => b.width)); let tight = 0; for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) { const a = bx[i], b = bx[j]; if (Math.abs(a.y - b.y) < a.height && Math.abs((a.x + a.width / 2) - (b.x + b.width / 2)) < w0 * 1.25) tight++; }
      const ys = bx.map((b) => b.y + b.height / 2);
      return { n: ms.length, w: Math.round(bx[0].width), graded: graded.length, withText: graded.filter((m) => m.querySelector('text')).length, tight, ySpread: Math.round(Math.max(...ys) - Math.min(...ys)), rightward: bx.every((b, i) => !i || b.x > bx[i - 1].x),
        off: mine.filter((b) => b.left < p.left + 4 || b.right > p.right - 4 || b.top < p.top + 60 || b.bottom > p.bottom - 4).length }; });
    expect(r.withText === r.graded, `${dir} ${where}: every graded boulder shows its grade (${r.withText}/${r.graded}, chips ${r.w}px)`);
    expect(r.tight === 0, `${dir} ${where}: a third of a chip between neighbours, nothing stacked`);
    if (one) expect(r.rightward, `${dir} ${where}: one after another, left to right`);
    expect(r.off === 0, `${dir} ${where}: your boulders on screen`);
  };
  console.log(`-- ${dir}`);
  const spot = (i) => page.locator(`svg [data-spot="${H10}:${i}"]`);
  const attrs = (i) => spot(i).evaluate((e) => ({ g: e.dataset.g ?? null, c: e.dataset.c ?? null, done: e.hasAttribute('data-done') }));
  const noWords = async (where) => { const t = await phone.innerText(); expect(!/Tap |yours|boulders are|finished\b|Swapped|given back|is up|Day started/.test(t), `${dir} ${where}: no instruction or toast lines (${t.replace(/\s+/g, ' ').slice(0, 80)})`); };
  if (dir === 'b') { await go('b-plan'); await shot('0-plan'); await noWords('plan'); await tap('[data-start]'); }
  else await go(dir);
  await shot('1-today'); await noWords('today');
  await tap(`[data-pin="${H10}"]`); await shot('2-wall'); await readable('Hummingbird 10', true);
  await tap(`[data-sec="${H10}:0"]`);
  expect(await page.locator(`[data-sec="${H10}:0"] text`).textContent() === 'You' && await page.locator('#bank').isVisible(), `${dir}: took the left section, the panel is open on your first boulder`);
  await shot('3-taken'); await noWords('taken');
  if (dir === 'a') {
    await tap('#bank [data-g="4"]'); await tap('#bank [data-c="purple"]'); await tap('#bank [data-g="6"]'); await shot('4-picking'); await tap('#bank [data-c="blue"]');
    const a0 = await attrs(0), a1 = await attrs(1); expect(a0.g === '4' && a0.c === 'purple' && a1.g === '6' && a1.c === 'blue', `a: grade then colour, and it moves on (${JSON.stringify([a0, a1])})`);
  } else {
    const dealt = await page.evaluate((w) => [...document.querySelectorAll(`svg [data-spot^="${w}:"][data-mine]`)].map((e) => e.dataset.g ?? null), H10);
    expect(dealt.every((g) => g != null), `b: your grades are dealt (${dealt.join(',')})`); await shot('4-dealt');
    await tap('#bank [data-c="green"]'); await tap('#bank [data-g="5"]'); const a0 = await attrs(0); expect(a0.c === 'green', `b: a colour tap (${JSON.stringify(a0)})`);
  }
  // Finished waits for a grade and a colour
  const last = await page.evaluate((w) => [...document.querySelectorAll(`svg [data-spot^="${w}:"][data-mine]`)].map((e) => +e.dataset.spot.split(':')[1]).pop(), H10);
  await tap(`svg [data-spot="${H10}:${last}"]`); const before = await attrs(last);
  if (!before.c) { await tap('button[data-done]'); expect(!(await attrs(last)).done, `${dir}: Finished does nothing until it has a colour`); }
  await tap(`svg [data-spot="${H10}:0"]`); await tap('button[data-done]'); expect((await attrs(0)).done, `${dir}: marked the first boulder finished`); await shot('5-finished'); await noWords('finished');
  // hold a boulder, drag it onto the next one: they trade places
  { const s0 = await attrs(0), s1 = await attrs(1); const f = await spot(0).locator('.face').boundingBox(), t = await spot(1).locator('.face').boundingBox();
    const x = f.x + f.width / 2, y = f.y + f.height / 2, tx = t.x + t.width / 2, ty = t.y + t.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await sleep(450);
    for (let i = 1; i <= 10; i++) { await page.mouse.move(x + ((tx - x) * i) / 10, y + ((ty - y) * i) / 10 - 18 * Math.sin((Math.PI * i) / 10)); await sleep(25); }
    await sleep(120); await phone.screenshot({ path: `${OUT}/${dir}-6-lifted.png` }); await page.mouse.up(); await sleep(150); await phone.screenshot({ path: `${OUT}/${dir}-6b-sliding.png` }); await sleep(600);
    const n0 = await attrs(0), n1 = await attrs(1); expect(n0.g === s1.g && n0.c === s1.c && n1.g === s0.g && n1.c === s0.c && n1.done === s0.done, `${dir}: hold and drag swapped two boulders (${JSON.stringify([s0, s1, n0, n1])})`); await shot('7-swapped'); }
  // a quick drag that starts on a boulder still moves the map
  { const v0 = await page.locator('svg.map').getAttribute('viewBox'), a2 = await attrs(2), f = await spot(2).locator('.face').boundingBox(), x = f.x + f.width / 2, y = f.y + f.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(x - i * 10, y); await sleep(15); } await page.mouse.up(); await sleep(400);
    const v1 = await page.locator('svg.map').getAttribute('viewBox'); expect(v0 !== v1 && JSON.stringify(await attrs(2)) === JSON.stringify(a2), `${dir}: a quick drag on a boulder pans the map and moves nothing`); }
  await tap('[data-back]'); await tap(`[data-pin="${H10}"]`); // back out and in again: the wall reframes on your section
  await readable('your section');
  { const pb = await phone.boundingBox(); await page.mouse.move(pb.x + 300, pb.y + 680); await page.mouse.down(); for (let i = 1; i <= 10; i++) { await page.mouse.move(pb.x + 300 - i * 15, pb.y + 680); await sleep(20); } await page.mouse.up(); await sleep(400); await shot('8-dragged-along'); }
  await tap(`[data-sec="${H10}:2"]`); expect(await page.locator(`[data-sec="${H10}:0"] text`).textContent() === 'You', `${dir}: a finished boulder keeps your first section when you take a second`);
  await tap(`[data-sec="${H10}:2"]`); expect(await page.locator(`[data-sec="${H10}:2"] text`).textContent() === 'Open', `${dir}: tap You to give a section back`);
  // 3:30 p.m.: a finished wall is published on its own, in its wall colour
  await go(`${dir}-end`); await shot('6-end');
  await tap(`[data-pin="${H9}"]`); await readable('Hummingbird 9, finished');
  const bg = await page.locator('[data-publish]').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg === 'rgb(127, 186, 217)', `${dir}: Publish is Hummingbird's sky blue (${bg})`); await shot('7-publish');
  await tap('[data-publish]'); expect((await page.locator(`[data-pin="${H9}"]`).innerText()).includes('up'), `${dir}: Hummingbird 9 published, its pin says up`); await noWords('published');
  expect(await page.locator(`[data-pin="${H9}"]`).isVisible(), `${dir}: the published wall stays on screen`); await shot('8-published');
  expect(errors.length === 0, `${dir}: no console errors ${errors.join(' | ')}`);
  await page.context().close();
}
for (const d of ['a', 'b']) await run(d);
// desktop: the page as the owner opens it
{ const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await page.goto(`file://${HERE}index.html#a`); await sleep(900); await page.locator(`[data-pin="${H10}"]`).click(); await sleep(800); await page.screenshot({ path: `${OUT}/desktop.png` }); }
await b.close();
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
