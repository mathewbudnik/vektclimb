// Click-through of round 3 (three ways to run the day) at phone width, as one setter at 7 a.m. and at 3:30 p.m.
// Run from the repo root: node docs/prototypes/setter-day-flow-2026-12-15/r3/check.mjs   (shots go to r3/shots/)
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
      let tight = 0; for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) { const a = bx[i], b = bx[j]; if (Math.abs(a.y - b.y) < a.height && Math.abs((a.x + a.width / 2) - (b.x + b.width / 2)) < a.width * 1.25) tight++; }
      const ys = bx.map((b) => b.y + b.height / 2);
      return { n: ms.length, w: Math.round(bx[0].width), graded: graded.length, withText: graded.filter((m) => m.querySelector('text')).length, tight, ySpread: Math.round(Math.max(...ys) - Math.min(...ys)), rightward: bx.every((b, i) => !i || b.x > bx[i - 1].x),
        off: mine.filter((b) => b.left < p.left + 4 || b.right > p.right - 4 || b.top < p.top + 60 || b.bottom > p.bottom - 4).length }; });
    expect(r.withText === r.graded, `${dir} ${where}: every graded boulder shows its grade (${r.withText}/${r.graded}, chips ${r.w}px)`);
    expect(r.tight === 0, `${dir} ${where}: a third of a chip between neighbours, nothing stacked`);
    if (one) expect(r.rightward, `${dir} ${where}: one after another, left to right`);
    expect(r.off === 0, `${dir} ${where}: your boulders on screen`);
  };
  console.log(`-- ${dir}`);
  if (dir === 'b') { await go('b-plan'); await shot('0-plan'); await tap('[data-start]'); }
  else await go(dir);
  await shot('1-today');
  await tap(`[data-pin="${H10}"]`); await shot('2-wall'); await readable('Hummingbird 10', true);
  await tap(`[data-sec="${H10}:0"]`);
  expect((await phone.innerText()).includes(dir === 'b' ? 'Yours:' : 'boulders are yours'), `${dir}: took the left section`);
  await shot('3-taken');
  if (dir === 'a') {
    await tap('[data-g="4"]'); await tap('[data-c="purple"]'); await tap('[data-g="6"]'); await shot('4-picking');
    await tap('[data-c="blue"]'); await tap(`[data-spot="${H10}:0"]`); await tap('[data-done]'); expect((await phone.innerText()).includes('V4 purple finished'), 'a: marked V4 purple finished'); await shot('5-finished');
  } else if (dir === 'b') {
    await tap(`[data-spot="${H10}:1"]`); expect(await page.locator('#card').isVisible(), 'b: the card opens on the boulder'); await shot('4-card');
    await tap('[data-dg="1"]'); await tap('[data-c="green"]'); await tap('[data-swap]'); await tap(`[data-spot="${H10}:3"]`);
    expect((await phone.innerText()).includes('Swapped'), 'b: swapped two boulders'); await tap('[data-done]'); await shot('5-finished');
  } else {
    const box = await page.locator(`[data-spot="${H10}:0"] .face`).boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(x, y - i * 8); await sleep(30); } await shot('4-drag-grade'); await page.mouse.up(); await sleep(600);
    const b2 = await page.locator(`[data-spot="${H10}:0"] .face`).boundingBox(), x2 = b2.x + b2.width / 2, y2 = b2.y + b2.height / 2;
    await page.mouse.move(x2, y2); await page.mouse.down(); for (let i = 1; i <= 6; i++) { await page.mouse.move(x2 + i * 10, y2); await sleep(30); } await shot('5-drag-colour'); await page.mouse.up(); await sleep(600);
    expect(await page.locator(`[data-spot="${H10}:0"] text`).count() === 1, 'c: dragging gave the boulder a grade');
    await tap(`[data-spot="${H10}:0"]`); expect((await phone.innerText()).includes('finished'), 'c: a tap marks it finished');
  }
  await readable('your section');
  { const pb = await phone.boundingBox(); await page.mouse.move(pb.x + 300, pb.y + 680); await page.mouse.down(); for (let i = 1; i <= 10; i++) { await page.mouse.move(pb.x + 300 - i * 15, pb.y + 680); await sleep(20); } await page.mouse.up(); await sleep(400); await shot('5b-dragged-along'); }
  await tap(`[data-sec="${H10}:2"]`); expect(await page.locator(`[data-sec="${H10}:0"] text`).textContent() === 'You', `${dir}: a finished boulder keeps your first section when you take a second`);
  await tap(`[data-sec="${H10}:2"]`); expect((await phone.innerText()).includes('Section given back'), `${dir}: tap You to give a section back`);
  // 3:30 p.m.: a finished wall is published on its own, in its wall colour
  await go(`${dir}-end`); await shot('6-end');
  await tap(`[data-pin="${H9}"]`); await readable('Hummingbird 9, finished');
  const bg = await page.locator('[data-publish]').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg === 'rgb(127, 186, 217)', `${dir}: Publish is Hummingbird's sky blue (${bg})`); await shot('7-publish');
  await tap('[data-publish]'); expect((await phone.innerText()).includes('Hummingbird 9 is up'), `${dir}: Hummingbird 9 published`);
  expect(await page.locator(`[data-pin="${H9}"]`).isVisible(), `${dir}: the published wall stays on screen`); await shot('8-published');
  expect(errors.length === 0, `${dir}: no console errors ${errors.join(' | ')}`);
  await page.context().close();
}
for (const d of ['a', 'b', 'c']) await run(d);
// desktop: the page as the owner opens it
{ const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await page.goto(`file://${HERE}index.html#b`); await sleep(900); await page.locator(`[data-pin="${H10}"]`).click(); await sleep(800); await page.screenshot({ path: `${OUT}/desktop.png` }); }
await b.close();
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
