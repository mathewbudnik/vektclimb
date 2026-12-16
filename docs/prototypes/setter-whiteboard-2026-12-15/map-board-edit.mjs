// Mock-up: the map is the setting board (owner 2026-12-15). The live climber map (signed out, GETs only), zoomed on
// Hummingbird; today's zones are Hummingbird 8, 10 and 11. Restyled in the page for the mock: other walls dim, today's
// boulders hollow until someone takes them, initials at each zone's name, your four ringed, a small colour tray.
import { createRequire } from 'node:module';
const pw = createRequire('/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port/package.json')('playwright');
const ENGINE = process.env.ENGINE ?? 'chromium';
const b = await pw[ENGINE].launch();
const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.route('**/api/**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto('http://localhost:5181/?mapfirst=1');
await page.waitForSelector('[data-count-zone], [data-mark]', { timeout: 30000 }); await sleep(2500);
const hb = await page.locator('text=Hummingbird').first().boundingBox();
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + 60);
for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -180); await sleep(900); }
await sleep(1200);
// Bring Hummingbird 10 up above the tray: drag the map up.
await page.mouse.move(200, 600); await page.mouse.down(); await page.mouse.move(200, 600 - +(process.env.PAN ?? 170), { steps: 12 }); await page.mouse.up();
await sleep(1500);

await page.addStyleTag({ content: `
  [data-mb-dim] { opacity: 0.16 !important; }
  [data-mb-open] > [data-mark] { background: transparent !important; color: transparent !important; box-shadow: none !important; outline: 1.5px dashed rgb(255 255 255 / 0.55); outline-offset: -1.5px; }
  [data-mb-old] > [data-mark] { background: rgb(18 18 20 / 0.85) !important; color: rgb(255 255 255 / 0.55) !important; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.4), 0 0 0 1.5px #121214 !important; outline: 1px dashed rgb(255 255 255 / 0.0); }
  [data-mb-mine] > [data-mark] { box-shadow: 0 0 0 1.5px #121214, 0 0 0 3.5px #a77bff !important; }
  [data-mb-mine][data-mb-open] > [data-mark] { outline-color: #a77bff; box-shadow: none !important; }
  [data-mb-warn]::after { content: ''; position: absolute; right: -4px; top: -4px; width: 8px; height: 8px; border-radius: 50%; background: #ffb020; box-shadow: 0 0 0 1.5px #121214; }
  .mb-ed { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 10px; width: 366px; }
  .mb-ed .gr { display: flex; justify-content: space-between; }
  .mb-ed .gr b { font-weight: 500; font-size: 13px; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 999px; color: #c9c8cf; }
  .mb-ed .gr b.on { background: #f2f2f3; color: #121214; }
  .mb-ed .cr { display: flex; justify-content: space-between; align-items: center; }
  .mb-ed .cr .s { width: 30px; height: 30px; border-radius: 9px; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.18); position: relative; }
  .mb-ed .cr .s.blk { box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.8); }
  .mb-ed .cr .s.on::after { content: ''; position: absolute; inset: -4px; border-radius: 12px; box-shadow: 0 0 0 2px #f2f2f3; }
  .mb-ed .cr .gap { width: 6px; }
  .mb-ed .cap { font-size: 12px; color: #8e8d96; text-align: center; }
  [data-mb-sel] { transform: scale(1.35); z-index: 5; }
  [data-mb-sel] > [data-mark] { box-shadow: 0 0 0 1.5px #121214, 0 0 0 3.5px #fff !important; }
  .mb-ini { display: inline-flex; gap: 2px; margin-left: 5px; }
  .mb-ini i { font-style: normal; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-size: 10px; font-weight: 600; background: #3a3a42; color: #fff; text-shadow: none; }
  .mb-ini i.me { background: #7c1fff; }
  button:has(> * ), [aria-label^='Gym:'] { }
  .mb-glass { position: fixed; left: 50%; transform: translateX(-50%); bottom: 28px; z-index: 50; background: rgb(30 30 36 / 0.72); backdrop-filter: blur(14px) saturate(180%); -webkit-backdrop-filter: blur(14px) saturate(180%); border-radius: 22px; box-shadow: 0 6px 18px rgb(0 0 0 / 0.35); color: #f2f2f3; font-family: inherit; }
  .mb-glass::before { content: ''; position: absolute; inset: 0; padding: 1px; border-radius: inherit; pointer-events: none; background: linear-gradient(140deg, rgb(255 255 255 / 0.62), rgb(255 255 255 / 0.1) 35%, rgb(255 255 255 / 0.06) 65%, rgb(255 255 255 / 0.32)); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
  .mb-hint { padding: 10px 16px; font-size: 14px; font-weight: 500; white-space: nowrap; }
  .mb-tray { padding: 10px 12px; display: grid; grid-template-columns: auto auto; gap: 8px 10px; align-items: center; font-size: 12px; font-weight: 500; }
  .mb-tray .k { color: #8e8d96; }
  .mb-tray .r { display: flex; gap: 8px; }
  .mb-tray .s { width: 26px; height: 26px; border-radius: 8px; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.18); position: relative; }
  .mb-tray .s.on::after { content: ''; position: absolute; inset: -4px; border-radius: 11px; box-shadow: 0 0 0 2px #f2f2f3; }
  .mb-tray .s.off { opacity: 0.25; }
`});


await page.evaluate(() => {
  [...document.querySelectorAll('button')].filter((e) => /^(Map layers|You)$/.test(e.textContent.trim())).forEach((e) => (e.style.display = 'none'));
  const C = { red: '#E5484D', orange: '#F07A1E', yellow: '#F6DC3C', pink: '#F27FB8', blue: '#3E8BF0', green: '#35C27A', purple: '#9B6BFF', black: '#1B1B1F', white: '#F2F2F3' };
  const WARM = new Set(['red', 'orange', 'yellow', 'pink']);
  const TODAY = { 'sst-w4493': ['J', 'D'], 'sst-w4494': ['K'], 'sst-w4498': ['L'] };
  const PICKS = { J: [['V3', 'red'], ['V5', 'blue'], ['V1', 'yellow'], ['V7', 'green']], D: [['V2', 'black'], ['V6', 'pink'], ['V4', 'blue'], ['V0', 'orange']], K: [['V1', 'purple'], ['V5', 'red'], ['V3', 'green'], ['V8', 'yellow']], L: [['V2', 'yellow'], ['V5', 'black'], ['V3', 'pink'], ['V7', 'blue']] };
  const chips = [...document.querySelectorAll('[data-chip-wall]')];
  const order = (w) => chips.filter((c) => c.getAttribute('data-chip-wall') === w).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  const paint = (c, g, col) => { const m = c.querySelector('[data-mark]'); c.removeAttribute('data-mb-open'); m.textContent = g; m.style.background = C[col]; m.style.color = col === 'black' ? '#fff' : '#16141c'; m.style.boxShadow = col === 'black' ? 'inset 0 0 0 1.5px rgba(255,255,255,.85), 0 0 0 1.5px #121214' : ''; c.dataset.col = col; c.dataset.g = g; };
  for (const ch of chips) if (!(ch.getAttribute('data-chip-wall') in TODAY)) ch.setAttribute('data-mb-dim', '');
  for (const [w, who] of Object.entries(TODAY)) order(w).forEach((c, i) => { const s = who[Math.floor(i / 4)]; if (!s) { c.setAttribute('data-mb-open', ''); c.querySelector('[data-mark]').textContent = ''; return; } const [g, col] = PICKS[s][i % 4]; paint(c, g, col); });
  for (const l of document.querySelectorAll('[data-wall-name]')) {
    const w = l.getAttribute('data-wall-name');
    if (!(w in TODAY)) { l.setAttribute('data-mb-dim', ''); continue; }
    l.firstChild && (l.firstChild.textContent = l.textContent.replace(/ · \d+$/, ''));
    const span = document.createElement('span'); span.className = 'mb-ini'; span.dataset.mbIni = w; span.innerHTML = TODAY[w].map((s) => `<i>${s}</i>`).join(''); l.appendChild(span);
  }
  document.querySelectorAll('[data-count-zone]').forEach((e) => e.setAttribute('data-mb-dim', ''));
  const dock = document.createElement('div'); dock.className = 'mb-glass mb-hint'; dock.id = 'mb-dock'; dock.textContent = 'Tap a zone’s name to take four spots'; document.body.appendChild(dock);
  const mine = () => order('sst-w4498').filter((c) => c.hasAttribute('data-mb-mine'));
  const hint = (t) => { dock.className = 'mb-glass mb-hint'; dock.textContent = t; };
  const editor = (g, col) => {
    dock.className = 'mb-glass mb-ed';
    const gr = Array.from({ length: 11 }, (_, i) => `V${i}`).map((v) => `<b class="${v === g ? 'on' : ''}">${v}</b>`).join('');
    const sw = (k) => `<span class="s ${k === 'black' ? 'blk' : ''} ${k === col ? 'on' : ''}" style="background:${C[k]}"></span>`;
    dock.innerHTML = `<div class="gr">${gr}</div><div class="cr">${['red', 'orange', 'yellow', 'pink'].map(sw).join('')}<span class="gap"></span>${['blue', 'green', 'purple', 'black', 'white'].map(sw).join('')}</div><div class="cap">Tap another of your spots to swap places</div>`;
  };
  const warns = () => {
    document.querySelectorAll('[data-mb-warn]').forEach((e) => e.removeAttribute('data-mb-warn'));
    const col = order('sst-w4498'); const out = [];
    for (let i = 1; i < col.length; i++) { const a = col[i - 1].dataset.col, b = col[i].dataset.col; if (WARM.has(a) && WARM.has(b)) { col[i - 1].setAttribute('data-mb-warn', ''); col[i].setAttribute('data-mb-warn', ''); out.push(`${b[0].toUpperCase() + b.slice(1)} next to ${a}`); } }
    return out;
  };
  window.__mb = {
    take() { const w = 'sst-w4498'; order(w).filter((c) => c.hasAttribute('data-mb-open')).slice(0, 4).forEach((c) => c.setAttribute('data-mb-mine', '')); document.querySelector(`[data-mb-ini="${w}"]`).insertAdjacentHTML('beforeend', '<i class="me">M</i>'); hint('Tap one of your spots to give it a grade and colour'); },
    edit(i, g, col) { const c = mine()[i]; document.querySelectorAll('[data-mb-sel]').forEach((e) => e.removeAttribute('data-mb-sel')); c.setAttribute('data-mb-sel', ''); if (g) paint(c, g, col); editor(g, col); },
    fill(list) { mine().forEach((c, i) => paint(c, ...list[i])); document.querySelectorAll('[data-mb-sel]').forEach((e) => e.removeAttribute('data-mb-sel')); const w = warns(); hint(w.length ? `${w[0]}: both warm` : 'Done'); },
    select(i) { mine()[i].setAttribute('data-mb-sel', ''); const c = mine()[i]; editor(c.dataset.g, c.dataset.col); },
    swap(i, j) { const a = mine()[i], b = mine()[j]; const A = [a.dataset.g, a.dataset.col], B = [b.dataset.g, b.dataset.col]; paint(a, ...B); paint(b, ...A); a.removeAttribute('data-mb-sel'); const w = warns(); hint(w.length ? `${w[0]}: both warm` : 'Swapped places'); },
  };
});
const shot = async (n) => { await sleep(350); await page.screenshot({ path: `e-${n}.jpg`, type: 'jpeg', quality: 84 }); };
await shot('1-today');
await page.evaluate(() => __mb.take()); await shot('2-taken');
await page.evaluate(() => __mb.edit(0, 'V10', 'red')); await shot('3-edit');
await page.evaluate(() => __mb.fill([['V10', 'red'], ['V6', 'orange'], ['V4', 'blue'], ['V1', 'green']])); await shot('4-warn');
await page.evaluate(() => __mb.select(1)); await shot('5-select');
await page.evaluate(() => __mb.swap(1, 2)); await shot('6-swapped');
console.log('errors', errs.slice(0, 3));
await b.close();
