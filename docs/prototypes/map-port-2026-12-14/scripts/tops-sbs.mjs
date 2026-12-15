// Labelled proof JPEGs for the wall-tops work, from the PNGs tops.mjs wrote (scratchpad/tops): under 400 KB each, in docs/prototypes/map-port-2026-12-14/tops/.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const sharp = createRequire(`${ROOT}/package.json`)('sharp');
const D = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/tops';
const OUT = `${ROOT}/docs/prototypes/map-port-2026-12-14/tops`; fs.mkdirSync(OUT, { recursive: true });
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
await sheet('a-rest', [[f('before-rest'), 'previous build (stroked zone lines)'], [f('after-rest'), 'new: wall tops coloured']], { withMae: true });
await sheet('b-hummingbird-3x', [[f('before-hum3'), 'Hummingbird 3x, before'], [f('after-hum3'), 'Hummingbird 3x, after']], { scale: 0.6 });
await sheet('b-comp-3x', [[f('before-comp3'), 'Comp Wall run 3x, before'], [f('after-comp3'), 'Comp Wall run 3x, after']], { scale: 0.6 });
const turns = [0, 90, 180, 270];
await sheet('c-turns-before', turns.map((t) => [f(`before-turn${t}`), `before, ${t} deg`]), { scale: 0.5 });
await sheet('c-turns-after', turns.map((t) => [f(`after-turn${t}`), `after, ${t} deg`]), { scale: 0.5 });
await sheet('d-zoom-comp', [[f('lab-zoom-comp'), 'mock-up (lab route), Comp Wall 17'], [f('after-zoom-comp'), 'build, tap the count']], { withMae: true });
await sheet('e-zoom-pearl', [[f('lab-zoom-pearl'), 'mock-up (lab route), Pearl'], [f('after-zoom-pearl'), 'build, tap the name']], { withMae: true });
await sheet('f-memorial', [[f('after-rest'), 'Silver Street'], [f('after-memorial'), 'Memorial City (no colour families, no tops)']], { scale: 0.7 });
await sheet('g-desktop', [[f('lab-desktop'), 'mock-up 1280x800'], [f('after-desktop'), 'build 1280x800']], { scale: 0.6, withMae: true });
if (fs.existsSync(f('after-zoom-comp-t180'))) await sheet('h-zoom-turned', [[f('after-zoom-comp-t180'), 'build, turned 180 deg then zoomed on Comp Wall']], { scale: 0.7 });
