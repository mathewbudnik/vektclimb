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
  [data-mb-open] > [data-mark] { background: rgb(18 18 20 / 0.85) !important; color: rgb(255 255 255 / 0.55) !important; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.4), 0 0 0 1.5px #121214 !important; outline: 1px dashed rgb(255 255 255 / 0.0); }
  [data-mb-mine] > [data-mark] { box-shadow: 0 0 0 1.5px #121214, 0 0 0 3.5px #a77bff !important; }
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

const result = await page.evaluate(() => {
  // The climber HUD isn't on the setter's map.
  [...document.querySelectorAll('button')].filter((e) => /^(Map layers|You)$/.test(e.textContent.trim())).forEach((e) => (e.style.display = 'none'));
  // Clearly separated hold colours: lemon yellow vs a deep orange.
  const C = { red: '#E5484D', orange: '#F07A1E', yellow: '#F6DC3C', pink: '#F27FB8', blue: '#3E8BF0', green: '#35C27A', purple: '#9B6BFF', black: '#26262B', white: '#F2F2F3' };
  const TODAY = { 'sst-w4493': ['J', 'D'], 'sst-w4494': ['K'], 'sst-w4498': [] };
  const PICKS = { J: ['red', 'blue', 'yellow', 'green'], D: ['orange', 'purple', 'pink', 'blue'], K: ['yellow', 'green', 'red', 'purple'] };
  const chips = [...document.querySelectorAll('[data-chip-wall]')];
  for (const ch of chips) {
    const w = ch.getAttribute('data-chip-wall');
    if (!(w in TODAY)) { ch.setAttribute('data-mb-dim', ''); continue; }
  }
  for (const [w, who] of Object.entries(TODAY)) {
    const mine = chips.filter((c) => c.getAttribute('data-chip-wall') === w).sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left));
    mine.forEach((c, i) => {
      const s = who[Math.floor(i / 4)];
      const m = c.querySelector('[data-mark]');
      if (!s) { c.setAttribute('data-mb-open', ''); return; }
      const col = PICKS[s][i % 4];
      m.style.background = C[col]; m.style.color = col === 'black' ? '#fff' : '#16141c';
      c.setAttribute('data-mb-by', s);
    });
  }
  for (const l of document.querySelectorAll('[data-wall-name]')) {
    const w = l.getAttribute('data-wall-name');
    if (!(w in TODAY)) { l.setAttribute('data-mb-dim', ''); continue; }
    l.firstChild && (l.firstChild.textContent = l.textContent.replace(/ · \d+$/, ''));
    const span = document.createElement('span'); span.className = 'mb-ini'; span.dataset.mbIni = w;
    span.innerHTML = TODAY[w].map((s) => `<i>${s}</i>`).join('');
    l.appendChild(span);
  }
  // Zone counts and other labels at this zoom that aren't today's: dim.
  document.querySelectorAll('[data-count-zone]').forEach((e) => e.setAttribute('data-mb-dim', ''));
  const hint = document.createElement('div'); hint.className = 'mb-glass mb-hint'; hint.id = 'mb-dock'; hint.textContent = 'Tap a zone’s name to take four boulders';
  document.body.appendChild(hint);
  window.__mb = { C };
  return Object.keys(TODAY).map((w) => w + ':' + chips.filter((c) => c.getAttribute('data-chip-wall') === w).length);
});
console.log('zones', result);
const shot = async (n) => { await sleep(350); await page.screenshot({ path: `${ENGINE[0]}-${n}.jpg`, type: 'jpeg', quality: 84 }); };
await shot('1-today');

// Tap Hummingbird 11's name: the next four open boulders there are yours.
await page.evaluate(() => {
  const w = 'sst-w4498';
  const open = [...document.querySelectorAll(`[data-chip-wall="${w}"][data-mb-open]`)].sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left)).slice(0, 4);
  open.forEach((c) => { c.setAttribute('data-mb-mine', ''); });
  document.querySelector(`[data-mb-ini="${w}"]`).insertAdjacentHTML('beforeend', '<i class="me">M</i>');
  const C = window.__mb.C;
  const d = document.getElementById('mb-dock'); d.className = 'mb-glass mb-tray';
  const row = (ks) => ks.map((k) => `<span class="s" style="background:${C[k]}"></span>`).join('');
  d.innerHTML = `<span class="k">Warm 0/2</span><span class="r">${row(['red', 'orange', 'yellow', 'pink'])}</span><span class="k">Cool 0/2</span><span class="r">${row(['blue', 'green', 'purple', 'black'])}</span>`;
});
await shot('2-taken');

// Colours picked, warm and cool alternating; the tray fills its two and two.
await page.evaluate(() => {
  const C = window.__mb.C; const picks = ['orange', 'blue', 'pink', 'green'];
  [...document.querySelectorAll('[data-mb-mine]')].sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left)).forEach((c, i) => {
    c.removeAttribute('data-mb-open'); const m = c.querySelector('[data-mark]'); m.style.background = C[picks[i]]; m.style.color = '#16141c';
  });
  const d = document.getElementById('mb-dock');
  const row = (ks, on) => ks.map((k) => `<span class="s ${on.includes(k) ? 'on' : 'off'}" style="background:${C[k]}"></span>`).join('');
  d.innerHTML = `<span class="k">Warm 2/2</span><span class="r">${row(['red', 'orange', 'yellow', 'pink'], ['orange', 'pink'])}</span><span class="k">Cool 2/2</span><span class="r">${row(['blue', 'green', 'purple', 'black'], ['blue', 'green'])}</span>`;
});
await shot('3-coloured');

// Swap: tap one of yours, then K's neighbour; they trade places' grade and colour.
await page.evaluate(() => {
  const mine = [...document.querySelectorAll('[data-mb-mine]')].sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left));
  mine[0].setAttribute('data-mb-sel', '');
  const d = document.getElementById('mb-dock'); d.className = 'mb-glass mb-hint'; d.textContent = 'Tap another boulder to swap with it';
});
await shot('4-selected');
await page.evaluate(() => {
  const mine = [...document.querySelectorAll('[data-mb-mine]')].sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left));
  const a = mine[0].querySelector('[data-mark]'), b2 = mine[2].querySelector('[data-mark]');
  [a.style.background, b2.style.background] = [b2.style.background, a.style.background];
  [a.textContent, b2.textContent] = [b2.textContent, a.textContent];
  mine[0].removeAttribute('data-mb-sel');
  const d = document.getElementById('mb-dock'); d.textContent = 'Swapped';
});
await shot('5-swapped');
console.log('errors', errs.slice(0, 3));
await b.close();
