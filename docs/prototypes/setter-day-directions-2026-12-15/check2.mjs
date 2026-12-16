import { createRequire } from 'node:module';
const pw = createRequire('/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port/package.json')('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await pw.chromium.launch();
const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto('file://' + process.cwd() + '/index.html'); await sleep(1000);
const id = await page.evaluate(() => WALLS.find((w) => w.name === 'Hummingbird 11').id);
const center = async (sel) => { const bx = await page.locator(sel).first().boundingBox(); return [bx.x + bx.width / 2, bx.y + bx.height / 2]; };
const shot = async (n) => { await sleep(500); await page.screenshot({ path: `g-${n}.jpg`, type: 'jpeg', quality: 80, clip: { x: 0, y: 190, width: 390, height: 654 } }); };
// Hold a zone name: card.
await page.getByText('Hummingbird 11', { exact: true }).scrollIntoViewIfNeeded();
let [x, y] = await center(`text >> nth=0`).catch(() => [0, 0]);
const lab = await page.getByText('Hummingbird 11', { exact: true }).boundingBox(); [x, y] = [lab.x + lab.width / 2, lab.y + lab.height / 2];
await page.mouse.move(x, y); await page.mouse.down(); await sleep(700); await shot('1-hold-zone'); await page.mouse.up(); await sleep(200);
await page.locator('[data-act^="zoom"]').click(); await sleep(700);
await page.getByText('Hummingbird 11', { exact: true }).click({ force: true }); await sleep(600);
const ms = await page.evaluate((id) => [...document.querySelectorAll(`[data-spot^="${id}:"]`)].map((e) => e.dataset.spot), id);
const mine = await page.evaluate((id) => spotsMine(id), id).catch(() => null);
// set first two via tray
for (const [k, g, c] of [[0, 'V6', 'orange'], [1, 'V2', 'blue']]) { await page.locator(`[data-spot="${ms[k]}"]`).first().click({ force: true }); await page.locator(`[data-g="${g}"]`).click(); await page.locator(`[data-c="${c}"]`).click(); }
await shot('2-set');
// Hold a boulder: card.
[x, y] = await center(`[data-spot="${ms[0]}"]`); await page.mouse.move(x, y); await page.mouse.down(); await sleep(700); await shot('3-hold-boulder'); await page.mouse.up(); await sleep(300);
// Drag boulder 0 onto spot 3.
const [x2, y2] = await center(`[data-spot="${ms[3]}"]`);
await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 10, y + 6, { steps: 3 }); await page.mouse.move((x + x2) / 2, (y + y2) / 2, { steps: 6 }); await shot('4-dragging'); await page.mouse.move(x2, y2, { steps: 6 }); await page.mouse.up(); await shot('5-dropped');
// Drag onto someone else's spot.
const [x3, y3] = await center(`[data-spot="${ms[3]}"]`); const other = await page.evaluate(() => { const e = [...document.querySelectorAll('[data-spot]')].find((el) => { const [w, i] = el.dataset.spot.split(':'); return el.closest('svg') && el.querySelector('rect:nth-of-type(2)')?.getAttribute('fill')?.startsWith('#8F'); }); return e?.dataset.spot; });
// Pool curve
await page.locator('[data-dir="d"]').click(); await sleep(400); await page.getByText('Hummingbird 11', { exact: true }).click({ force: true }); await sleep(600); await shot('6-pool');
await page.locator('[data-stage="plan"]').click(); await shot('7-plan');
console.log('errors', errs);
await b.close();
