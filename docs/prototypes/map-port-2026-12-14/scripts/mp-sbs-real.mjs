// Side-by-sides for the map-port rest views: left the mock-up (the approved still, or the lab route captured the same way), right the real route.
// Reads the PNGs mp-real.mjs wrote (MODE=sw|gpu) and writes labelled JPEGs under 400 KB to docs/prototypes/map-port-2026-12-14/rest/.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const sharp = createRequire(`${ROOT}/package.json`)('sharp');
const STILL = '/Users/mathewbudnik/vektclimb/.claude/worktrees/e2e-main/docs/prototypes/halftone-map-2026-12-14/shots/r8-8-rest.png';
const D = '/private/tmp/claude-501/s/093841890009/scratchpad/mp';
const OUT = `${ROOT}/docs/prototypes/map-port-2026-12-14/rest`; fs.mkdirSync(OUT, { recursive: true });
const raw = async (p) => sharp(p).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const mae = async (a, b) => { const [x, y] = [await raw(a), await raw(b)]; if (x.info.width !== y.info.width || x.info.height !== y.info.height) return 'size differs'; let s = 0; for (let i = 0; i < x.data.length; i++) s += Math.abs(x.data[i] - y.data[i]); return (s / x.data.length).toFixed(2); };
const jobs = [
  ['a-rest-software', STILL, `${D}/real-sw/real-rest.png`, 'APPROVED r8-8-rest (software raster, Chivo)', 'map-port, real route / (software raster, Bricolage)'],
  ['b-rest-gpu', STILL, `${D}/real-gpu/real-rest.png`, 'APPROVED r8-8-rest (software raster, Chivo)', 'map-port, real route / (GPU raster, Bricolage)'],
  ['c-zoom-comp-wall', `${D}/real-sw/lab-zoom-comp.png`, `${D}/real-sw/real-zoom-comp.png`, 'mock-up, zoomed on Comp Wall (lab route now)', 'map-port, zoomed on Comp Wall 17 (wheel zoom)'],
  ['d-flick-menu', `${D}/real-sw/lab-flick.png`, `${D}/real-sw/real-flick.png`, 'mock-up, hold on a climb (lab route now)', 'map-port, hold on a climb'],
  ['e-memorial', `${D}/real-sw/real-rest.png`, `${D}/real-sw/real-rest-memorial.png`, 'Silver Street, map-port (same build)', 'Memorial City, map-port (no wall colours)'],
  ['f-desktop-1280x800', `${D}/real-sw/lab-rest-desktop.png`, `${D}/real-sw/real-rest-desktop.png`, 'mock-up 1280x800 (lab route now)', 'map-port 1280x800'],
  ['g-switch-off', `${D}/real-sw/base-rest-off.png`, `${D}/real-sw/real-rest-off.png`, 'switch OFF, before this work (commit 97c746a1)', 'switch OFF, map-port'],
];
const lab = (w, t) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="70"><rect width="100%" height="100%" fill="#111"/><text x="14" y="46" font-family="Helvetica" font-size="26" fill="#fff">${t.replace(/&/g, '&amp;')}</text></svg>`);
for (const [name, l, r, tl, tr] of jobs) {
  if (!fs.existsSync(l) || !fs.existsSync(r)) { console.log('skip', name); continue; }
  const [li, ri] = [(await raw(l)).info, (await raw(r)).info];
  const G = 24, T = 70, H = Math.max(li.height, ri.height);
  const m = await mae(l, r);
  const q = li.width > 800 ? 50 : 66;
  const img = await sharp({ create: { width: li.width + ri.width + G, height: H + T, channels: 3, background: '#111' } })
    .composite([{ input: lab(li.width, tl), left: 0, top: 0 }, { input: lab(ri.width, `${tr}  MAE ${m}`), left: li.width + G, top: 0 }, { input: l, left: 0, top: T }, { input: r, left: li.width + G, top: T }])
    .jpeg({ quality: q }).toBuffer();
  fs.writeFileSync(`${OUT}/${name}.jpg`, img);
  console.log(name, 'MAE', m, (img.length / 1024).toFixed(0) + 'KB');
}
