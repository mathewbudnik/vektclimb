// Item 3 proof: the mock-up (r9) and the build at the same camera, 390 wide, WebKit. A: wheel zoom about one point. B: Hummingbird 15's count tapped.
import { launch, open, sleep } from './wk-lib.mjs';
const OUT = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/wk';
const b = await launch();
const dev = { device: 'iPhone 13' };
const ready = async (p, lab) => { if (!lab) await p.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 }); await sleep(1800); };
const zoom = async (p) => { for (let i = 0; i < 7; i++) { await p.evaluate(() => { const v = document.querySelector('[data-map-viewport]') ?? document.querySelector('.htm [class*="touch-none"]'); v.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, clientX: 250, clientY: 430, bubbles: true, cancelable: true })); }); await sleep(30); } await sleep(1400); };
for (const [lab, url] of [[true, '/lab/halftone-map?v=r9&g=2'], [false, '/?mapfirst=1']]) {
  const A = await open(b, url, dev); await ready(A.page, lab); await zoom(A.page);
  await A.page.screenshot({ path: `${OUT}/cam-A-${lab ? 'lab' : 'build'}.png` }); await A.ctx.close();
  const B = await open(b, url, dev); await ready(B.page, lab);
  if (lab) await B.page.evaluate(() => window.__htmWall('sst-w4498'));
  else { const at = await B.page.evaluate(() => { const r = document.querySelector('[data-zoom-wall="sst-w4498"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await B.page.touchscreen.tap(...at); }
  await sleep(1400);
  await B.page.screenshot({ path: `${OUT}/cam-B-${lab ? 'lab' : 'build'}.png` }); await B.ctx.close();
}
await b.close();
