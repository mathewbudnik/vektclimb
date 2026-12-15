// Labelled proof JPEGs for the wall-tops work, from the PNGs tops.mjs wrote (scratchpad/layers): under 400 KB each, in docs/prototypes/map-port-2026-12-14/layers/.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const sharp = createRequire(`${ROOT}/package.json`)('sharp');
const D = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/layers';
const OUT = `${ROOT}/docs/prototypes/map-port-2026-12-14/layers`; fs.mkdirSync(OUT, { recursive: true });
const raw = async (p) => sharp(p).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const mae = async (a, b) => { const [x, y] = [await raw(a), await raw(b)]; if (x.info.width !== y.info.width || x.info.height !== y.info.height) return 'size differs'; let s = 0; for (let i = 0; i < x.data.length; i++) s += Math.abs(x.data[i] - y.data[i]); return (s / x.data.length).toFixed(2); };
const label = (w, t) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="70"><rect width="100%" height="100%" fill="#111"/><text x="14" y="46" font-family="Helvetica" font-size="26" fill="#fff">${t.replace(/&/g, '&amp;')}</text></svg>`);
const f = (n) => `${D}/${n}.png`;
const save = async (name, img) => {
  for (const q of [70, 60, 50, 40]) {
    const buf = await img.clone().jpeg({ quality: q }).toBuffer();
    if (buf.length < 400 * 1024 || q === 40) { fs.writeFileSync(`${OUT}/${name}.jpg`, buf); console.log(name, `q${q}`, (buf.length / 1024).toFixed(0) + 'KB'); return; }
  }
};
/** Panels side by side, each [png, title]; `scale` shrinks them. */
async function sheet(name, panels, { scale = 1, withMae = false } = {}) {
  const ims = [];
  for (const [p, t] of panels) {
    const info = (await raw(p)).info;
    const w = Math.round(info.width * scale), h = Math.round(info.height * scale);
    ims.push({ p, t, w, h, buf: scale === 1 ? p : await sharp(p).resize(w, h).toBuffer() });
  }
  const G = 24, T = 70, H = Math.max(...ims.map((i) => i.h)), W = ims.reduce((a, i) => a + i.w, 0) + G * (ims.length - 1);
  const m = withMae && ims.length === 2 ? await mae(ims[0].p, ims[1].p) : null;
  let x = 0; const comp = [];
  ims.forEach((i, k) => { comp.push({ input: label(i.w, i.t + (m && k === 1 ? `  MAE ${m}` : '')), left: x, top: 0 }, { input: i.buf, left: x, top: T }); x += i.w + G; });
  await save(name, sharp({ create: { width: W, height: H + T, channels: 3, background: '#111' } }).composite(comp));
}
const pair = (n, t) => [[f(`lab-${n}`), `mock-up: ${t}`], [f(`after-${n}`), `build: ${t}`]];
await sheet('a-menu', pair('menu', 'layers menu (mock-up has Heat, Crew tonight, All layers)'), { withMae: true });
await sheet('b-popularity-rest', pair('popularity', 'Heat on (build: Popularity)'), { withMae: true });
await sheet('b2-popularity-menu', pair('popularity-menu', 'Heat on, menu open (check on the row)'), { withMae: true });
await sheet('c-popularity-zoom', pair('popularity-zoom', 'Heat on, Comp Wall zoomed'), { withMae: true });
await sheet('d-mine', pair('mine', 'Mine on'), { withMae: true });
await sheet('d2-mine-zoom', pair('mine-zoom', 'Mine on, zoomed'), { withMae: true });
await sheet('e-projects', pair('projects', 'Projects on'), { withMae: true });
await sheet('e2-projects-zoom', pair('projects-zoom', 'Projects on, zoomed'), { withMae: true });
await sheet('e3-friends', pair('friends', 'Crew tonight on (build: Friends tonight)'), { withMae: true });
await sheet('e4-friends-zoom', pair('friends-zoom', 'Crew tonight, zoomed (initials vs counts)'), { withMae: true });
await sheet('f-signed-out-menu', [[f('after-signed-out-menu'), 'build: signed out, menu open'], [f('after-popularity-empty'), 'build: no sends this week, menu open']], { scale: 1 });
await sheet('g-counts-rest', [[f('before-turn0'), 'before: counts on the bands'], [f('after-turn0'), 'after: counts moved clear']], { withMae: true });
const turns = [0, 90, 180, 270];
await sheet('g2-turns-before', turns.map((t) => [f(`before-turn${t}`), `before, ${t} deg`]), { scale: 0.5 });
await sheet('g3-turns-after', turns.map((t) => [f(`after-turn${t}`), `after, ${t} deg`]), { scale: 0.5 });
await sheet('h-desktop-menu', pair('desktop-menu', 'desktop 1280x800, menu open'), { scale: 0.7 });
