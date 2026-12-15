// A gym-state poll that fails mid-session (a phone's network blip): what does the map-first screen do?
import { launch, open, sleep, errors } from './wk-lib.mjs';
const b = await launch();
const { page } = await open(b, '/?mapfirst=1', { device: 'iPhone 13' });
await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
await sleep(1500);
const state = () => page.evaluate(() => ({
  gymSheet: !!document.querySelector('[data-gym-sheet], [aria-label="Walls"]'),
  texts: ['Retry', 'Offline', 'offline', 'Walls'].filter((t) => document.body.innerText.includes(t)),
  hud: !!document.querySelector('[data-map-first-hud]'),
  inert: document.querySelector('[data-map-region]')?.hasAttribute('inert'),
}));
console.log('before', JSON.stringify(await state()));
await page.unroute('**/api/gyms/*/state');
await page.route('**/api/gyms/*/state', (r) => r.fulfill({ status: 503, body: 'down' }));
await sleep(33000);
console.log('after failed poll', JSON.stringify(await state()));
await page.screenshot({ path: `${process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/wk'}/offline-${process.env.TAG ?? 'before'}.png` });
console.log(errors.filter((e) => !/preloaded/.test(e)));
await b.close();
