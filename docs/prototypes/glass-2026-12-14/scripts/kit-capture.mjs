// Still of the sheet kit preview (/lab/preview/kit): 390x844 at DPR 2, GPU raster. Checks the kit renders at the
// mock-up's g=2 glass, titles at weight 800 in Bricolage, and that the header buttons take their taps (More, Close).
// node kit-capture.mjs   (PORT=5300; writes docs/prototypes/glass-2026-12-14/kit/kit.jpg)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-base';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5300';
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/kit`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`pageerror ${e}`));
  await page.route('**/api/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not mocked"}' }));
  await page.goto(`http://localhost:${PORT}/lab/preview/kit`);
  await page.waitForSelector('[data-sheet="kit"]');
  await page.evaluate(() => document.fonts.ready);
  await sleep(1400);
  const s = await page.evaluate(() => {
    const cs = (sel) => getComputedStyle(document.querySelector(sel));
    return {
      tile: cs('[data-control="project"]').backgroundColor,
      head: cs('[data-control="close"]').backgroundColor,
      sheet: cs('[data-sheet="kit"]').backgroundColor,
      detent: document.querySelector('[data-sheet="kit"]').getAttribute('data-detent'),
      sheetTop: Math.round(document.querySelector('[data-sheet="kit"]').getBoundingClientRect().top),
      titleWeight: cs('[data-sheet="kit"] h2.type-title').fontWeight,
      titleFamily: cs('[data-sheet="kit"] h2.type-title').fontFamily,
      numberWeight: cs('.type-number').fontWeight,
      bricolage800: document.fonts.check('800 28px "Bricolage Grotesque"'),
      ratingA: !!document.querySelector('[data-rating="a"]'),
      ratingB: !!document.querySelector('[data-rating="b"]'),
    };
  });
  check('glass tile at g=2 fill', s.tile === 'rgba(255, 255, 255, 0.13)', s.tile);
  check('header button at g=2 fill', s.head === 'rgba(255, 255, 255, 0.13)', s.head);
  check('sheet at g=2 fill', s.sheet === 'rgba(30, 30, 35, 0.84)', s.sheet);
  check('sheet at half detent', s.detent === 'half' && Math.abs(s.sheetTop - 844 * 0.48) < 4, `${s.detent}, top ${s.sheetTop}`);
  check('title weight 800', s.titleWeight === '800', s.titleWeight);
  check('big number weight 800', s.numberWeight === '800', s.numberWeight);
  check('title in Bricolage', /Bricolage/.test(s.titleFamily), s.titleFamily.slice(0, 40));
  check('Bricolage 800 loaded', s.bricolage800);
  check('rating a and b shown', s.ratingA && s.ratingB);
  await page.screenshot({ path: `${OUT}/kit.jpg`, type: 'jpeg', quality: 82 });
  await page.click('[data-control="more"]');
  await sleep(300);
  check('More takes its tap', (await page.getAttribute('[data-kit-preview]', 'data-kit-tapped')) === 'more');
  await page.click('[data-row="layer-mine"]');
  await sleep(200);
  check('pick row checks', (await page.getAttribute('[data-row="layer-mine"]', 'aria-pressed')) === 'true');
  await page.click('[data-control="close"]');
  await sleep(700);
  check('Close takes its tap and the sheet leaves', (await page.$('[data-kit-closed]')) !== null && (await page.$('[data-sheet="kit"]')) === null);
} finally {
  await b.close();
}
console.log(checks.join('\n'));
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'console errors: none');
console.log(`kit.jpg ${Math.round(fs.statSync(`${OUT}/kit.jpg`).size / 1024)} KB`);
