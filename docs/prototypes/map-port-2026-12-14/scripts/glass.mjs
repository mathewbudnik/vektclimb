import { createRequire } from 'node:module';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const require = createRequire(`${ROOT}/package.json`);
const pw = require(`${ROOT}/node_modules/playwright`);
import fs from 'node:fs';
const OUT = `${ROOT}/docs/prototypes/map-port-2026-12-14/glass`; fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const errs = [];
async function open(extra = '') {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto(`http://localhost:5299/glass-compare.html?v=r9&g=2${extra}`);
  await page.waitForSelector('[data-world-overlay]'); await sleep(1500);
  await page.evaluate(() => window.__htmWall('sst-w4509')); await sleep(2800);
  return { ctx, page };
}
const props = ['backgroundColor','backgroundImage','backdropFilter','boxShadow','border','borderRadius','width','height','transform','color','opacity','isolation','position','transitionProperty','zIndex','display','gap','fontSize','fontWeight'];
const grab = (page, sel) => page.evaluate(([sel, props]) => {
  const el = document.querySelector(sel); const cs = getComputedStyle(el); const o = { cls: el.className.toString().slice(0, 140) };
  for (const p of props) o[p] = cs[p];
  for (const ps of ['::before', '::after']) { const c = getComputedStyle(el, ps); o[ps] = { content: c.content, backgroundImage: c.backgroundImage, boxShadow: c.boxShadow, opacity: c.opacity, inset: c.inset }; }
  const lens = el.querySelector('[data-refract], [class*="liquid"], div[aria-hidden]');
  const lc = [...el.children].find((c) => c.hasAttribute('data-refract') || c.hasAttribute('data-glass-lens') || c.getAttribute('aria-hidden') === 'true');
  if (lc) { const l = getComputedStyle(lc); o.lens = { attrs: [...lc.attributes].map((a) => a.name + '=' + a.value.slice(0, 80)), backgroundColor: l.backgroundColor, backdropFilter: l.backdropFilter, boxShadow: l.boxShadow, borderRadius: l.borderRadius, position: l.position, inset: l.inset, width: l.width, height: l.height, zIndex: l.zIndex };
    const m = /url\(["']?#([^"')]+)/.exec(l.backdropFilter + ' ' + lc.getAttribute('style')); if (m) { const f = document.getElementById(m[1]); o.lensFilter = f ? f.outerHTML.replace(/href="data:[^"]{20,}"/g, 'href="data:…"').slice(0, 900) : 'no filter el ' + m[1]; } }
  return o; }, [sel, props]);
const report = {};
for (const [shape, ms, ks] of [['round', '[data-control="back"]', '[data-kit="round"]'], ['pill', '[data-control="layers"]', '[data-kit="pill"]']]) {
  const A = await open();
  const r = await (await A.page.locator(ms).boundingBox());
  const clip = { x: Math.max(0, r.x - 14), y: Math.max(0, r.y - 14), width: r.width + 28, height: r.height + 28 };
  report[shape] = { rect: r, mock: {}, kit: {} };
  report[shape].mock.rest = await grab(A.page, ms);
  await A.page.screenshot({ path: `${OUT}/${shape}-mockup-rest.png`, clip });
  await A.page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await A.page.mouse.down(); await sleep(250);
  report[shape].mock.pressed = await grab(A.page, ms);
  await A.page.screenshot({ path: `${OUT}/${shape}-mockup-pressed.png`, clip, });
  await A.page.mouse.up(); await A.ctx.close();
  const B = await open(`&kit=${shape}&x=${r.x}&y=${r.y}`);
  const kr = await B.page.locator(ks).boundingBox(); report[shape].kitRect = kr;
  report[shape].kit.rest = await grab(B.page, ks);
  await B.page.screenshot({ path: `${OUT}/${shape}-kit-rest.png`, clip });
  await B.page.mouse.move(kr.x + kr.width / 2, kr.y + kr.height / 2); await B.page.mouse.down(); await sleep(250);
  report[shape].kit.pressed = await grab(B.page, ks);
  await B.page.screenshot({ path: `${OUT}/${shape}-kit-pressed.png`, clip });
  await B.page.mouse.up(); await B.ctx.close();
}
fs.writeFileSync('/private/tmp/claude-501/s/093841890009/scratchpad/glass-report.json', JSON.stringify(report, null, 1));
await b.close(); console.log(errs.length ? errs.join('\n') : 'clean');
