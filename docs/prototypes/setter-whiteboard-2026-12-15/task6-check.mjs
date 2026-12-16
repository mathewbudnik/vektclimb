// Gym view of the map board (the mock's day) at 390 x 844 and 1440 x 900: header and a status pin beside each wall.
// Logs the header text, every pin and any overlap between pins and the header, plus console errors.
// Run: node docs/prototypes/setter-whiteboard-2026-12-15/task6-check.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { TODAY, boardState, installMapBoardApi } from './map-board-mock.mjs';

const HERE = new URL('.', import.meta.url).pathname;
const pw = createRequire(`${HERE}../../../package.json`)('playwright');
const BASE = process.env.BASE ?? 'http://localhost:5187';
const OUT = process.env.OUT ?? `${HERE}check`;
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch();

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1440, height: 900 }]]) {
  const page = await (await b.newContext({ viewport, deviceScaleFactor: 2 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await installMapBoardApi(page, boardState(), { missed: [], log: [], aborted: [] });
  await page.goto(`${BASE}/setter/sst/day/${TODAY}`);
  await page.waitForSelector('[data-map-board]', { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1800));
  console.log(`[${name}] header: ${(await page.locator('[data-day-head]').innerText()).replace(/\n/g, ' | ')}`);
  const boxes = await page.evaluate(() => {
    const r = (e) => { const x = e.getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom }; };
    return {
      head: r(document.querySelector('[data-day-head]')),
      pins: [...document.querySelectorAll('[data-pin]')].map((e) => ({ id: e.closest('[data-setter-label]')?.getAttribute('data-setter-label'), kind: e.getAttribute('data-pin'), text: e.textContent, pill: r(e.closest('[data-setter-label]')) })),
    };
  });
  const hit = (a, c) => a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
  for (const p of boxes.pins) console.log(`[${name}] pin ${p.id} ${p.kind}: ${p.text}`);
  const overlaps = [];
  boxes.pins.forEach((p, i) => {
    if (hit(p.pill, boxes.head)) overlaps.push(`${p.id}~header`);
    boxes.pins.slice(i + 1).forEach((q) => hit(p.pill, q.pill) && overlaps.push(`${p.id}~${q.id}`));
  });
  console.log(`[${name}] overlaps: ${overlaps.join(', ') || 'none'}; errors: ${errors.join(' / ') || 'none'}`);
  await page.screenshot({ path: `${OUT}/task6-${name}-1-gym.jpg`, type: 'jpeg', quality: 84 });
}
await b.close();
