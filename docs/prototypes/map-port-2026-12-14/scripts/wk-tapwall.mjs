// Item 2: tap a wall on the map-first screen in WebKit (iPhone, real touch). Prints what opened; shots into OUT.
import fs from 'node:fs';
import { launch, open, sleep, errors } from './wk-lib.mjs';
const OUT = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/wk';
fs.mkdirSync(OUT, { recursive: true });
const tag = process.env.TAG ?? 'before';
const b = await launch();
const { page } = await open(b, '/?mapfirst=1', { device: 'iPhone 13' });
await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
await sleep(2500);
const state = () => page.evaluate(() => ({
  sheet: !!document.querySelector('[data-wall-sheet], [data-sheet]'),
  texts: ['Open. One send takes it.', 'Sign in to log', 'Log'].filter((t) => document.body.innerText.includes(t)),
  tile: !!document.querySelector('[data-climb-tile], [data-wall-tile]'),
  inert: document.querySelector('[data-map-region]')?.hasAttribute('inert'),
  hud: !!document.querySelector('[data-map-first-hud]'),
  focusOff: !!document.querySelector('[data-focus-off]'),
  k: document.querySelector('[data-map-viewport]')?.getAttribute('data-angle'),
}));
console.log('rest', JSON.stringify(await state()));
// A point on a wall's top face that no count, name or mark covers.
const at = await page.evaluate(() => {
  for (const w of document.querySelectorAll('[data-layer="base"] [data-walls] > [data-wall-id]')) {
    const r = w.getBoundingClientRect();
    for (let fy = 0.3; fy < 0.8; fy += 0.1) for (let fx = 0.3; fx < 0.8; fx += 0.1) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 40 || x > innerWidth - 40 || y < 120 || y > innerHeight - 140) continue;
      const el = document.elementFromPoint(x, y);
      if (el?.closest('[data-wall-id]') === w && !el.closest('[data-zoom-wall],[data-zoom-structure],[data-chip-wall]')) return [x, y, w.getAttribute('data-wall-id')];
    }
  }
  return null;
});
console.log('tap at', at);
await page.screenshot({ path: `${OUT}/tap-${tag}-0.png` });
await page.touchscreen.tap(at[0], at[1]);
await sleep(1500);
console.log('after tap', JSON.stringify(await state()));
await page.screenshot({ path: `${OUT}/tap-${tag}-1.png` });
console.log(errors.filter((e) => !/preloaded/.test(e)));
await b.close();
