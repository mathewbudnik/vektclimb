import { createRequire } from 'node:module';
const pw = createRequire('/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port/package.json')('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await pw.chromium.launch();
for (const [W, H] of [[390, 844], [1280, 900]]) {
  const page = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto('file://' + process.cwd() + '/index.html'); await sleep(1200);
  const shot = async (n) => { await sleep(700); await page.screenshot({ path: `s-${W}-${n}.jpg`, type: 'jpeg', quality: 80, fullPage: false }); };
  const hb8 = await page.evaluate(() => WALLS.find((w) => w.name === 'Hummingbird 11').id);
  // A
  await shot('a0');
  await page.locator(`g[data-focus="${hb8}"] circle`).nth(1).click({ force: true }); await shot('a1a'); await page.locator(`[data-take="${hb8}"]`).first().click({ force: true }); await shot('a1');
  const mineSpots = async () => page.evaluate(() => [...document.querySelectorAll('[data-spot]')].map((e) => e.dataset.spot));
  const ms = (await mineSpots()).filter((s) => s.startsWith(hb8));
  await page.locator(`[data-spot="${ms[0]}"]`).first().click({ force: true }); await page.locator('[data-g="V6"]').click(); await page.locator('[data-c="orange"]').click(); await shot('a2');
  await page.locator(`[data-spot="${ms[1]}"]`).first().click({ force: true }); await page.locator('[data-g="V3"]').click(); await page.locator('[data-c="red"]').click(); await shot('a3');
  await page.locator(`[data-spot="${ms[1]}"]`).first().click({ force: true }); await shot('a3b'); await page.locator(`[data-spot="${ms[2]}"]`).first().click({ force: true }); await shot('a4');
  // B
  await page.locator('[data-dir="b"]').click(); await page.locator('[data-focus=""]').first().click(); await shot('b0');
  await page.locator(`[data-focus="${hb8}"]`).first().click({ force: true }); await shot('b1');
  // C
  await page.locator('[data-dir="c"]').click(); await shot('c0');
  // D
  await page.locator('[data-dir="d"]').click(); await shot('d0');
  await page.locator('[data-arm="V2"]').click(); await page.locator(`[data-spot="${ms[3]}"]`).first().click({ force: true }); await shot('d1');
  // Plan
  await page.locator('.hdr [data-focus=""]').click(); await shot('d2'); await page.locator('[data-stage="plan"]').click(); await shot('p0');
  console.log(W, 'errors', errs.slice(0, 4));
}
await b.close();
