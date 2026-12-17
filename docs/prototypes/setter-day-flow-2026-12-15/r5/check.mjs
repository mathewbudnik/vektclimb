// Click-through of round 5 (three grade pickers) at phone width: take a section, pick grades and colours, screenshot the panel.
// Run from the repo root: node docs/prototypes/setter-day-flow-2026-12-15/r5/check.mjs   (shots go to r5/shots/)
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
for (const dir of ['k', 'w', 'n']) {
  console.log(`-- ${dir}`);
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/fonts\.g/.test(m.text()) && errors.push(m.text()));
  const phone = page.locator('#phone');
  const tap = async (sel) => { await sleep(150); const box = await page.locator(sel).first().boundingBox(); if (!box) throw new Error(`${dir}: nothing at ${sel}`); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(650); };
  const attrs = (i) => page.locator(`svg [data-spot="${H10}:${i}"]`).evaluate((e) => ({ g: e.dataset.g ?? null, c: e.dataset.c ?? null }));
  await page.goto(`file://${HERE}index.html#${dir}`); await sleep(900);
  await tap(`[data-pin="${H10}"]`); await tap(`[data-sec="${H10}:0"]`);
  const n = await page.locator('#bank [data-g]').count();
  expect(n >= 14, `${dir}: every grade V0 to V13 can be picked (${n} grade buttons)`);
  await sleep(500); await phone.screenshot({ path: `${OUT}/${dir}-1-empty.png` });
  const pick = dir === 'w' ? await page.locator('#bank .wt').first().getAttribute('data-g') : '4';
  await tap(`#bank [data-g="${pick}"]`); await sleep(300); await phone.screenshot({ path: `${OUT}/${dir}-2-grade.png` });
  await tap('#bank [data-c="purple"]');
  const a0 = await attrs(0); expect(a0.g === pick && a0.c === 'purple', `${dir}: grade then colour lands on the first boulder (${JSON.stringify(a0)})`);
  await tap(`#bank [data-g="${dir === 'w' ? await page.locator('#bank .wt:not(.used)').first().getAttribute('data-g') : '7'}"]`);
  await sleep(300); await phone.screenshot({ path: `${OUT}/${dir}-3-next.png` });
  expect(errors.length === 0, `${dir}: no console errors (${errors.join(' | ')})`);
}
await b.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
