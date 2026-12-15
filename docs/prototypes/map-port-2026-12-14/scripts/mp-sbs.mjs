import { createRequire } from 'node:module';
const require = createRequire('/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port/package.json');
const sharp = require('sharp'); import fs from 'node:fs';
const A = '/Users/mathewbudnik/vektclimb/.claude/worktrees/e2e-main/docs/prototypes/halftone-map-2026-12-14/shots';
const D = '/private/tmp/claude-501/s/093841890009/scratchpad/mp';
const OUT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port/docs/prototypes/map-port-2026-12-14/baseline'; fs.mkdirSync(OUT, { recursive: true });
const names = fs.readdirSync(D + '/gpu').map((f) => f.replace('.png', '')).filter(n=>fs.existsSync(`${D}/sw/${n}.png`));
const raw = async (p) => (await sharp(p).removeAlpha().raw().toBuffer());
const W = 780, H = 1688, G = 24, T = 70;
for (const n of names) {
  const mode = n.startsWith('r9') ? 'gpu' : 'sw';
  const a = await raw(`${A}/${n}.png`), b = await raw(`${D}/${mode}/${n}.png`); let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  const mae = (s / a.length).toFixed(2);
  const lab = (t) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${T}"><rect width="100%" height="100%" fill="#111"/><text x="14" y="46" font-family="Helvetica" font-size="30" fill="#fff">${t}</text></svg>`);
  const img = await sharp({ create: { width: W * 2 + G, height: H + T, channels: 3, background: '#111' } })
    .composite([
      { input: lab(`APPROVED ${n}`), left: 0, top: 0 }, { input: lab(`map-port (${mode === 'gpu' ? 'GPU' : 'software'} raster) MAE ${mae}`), left: W + G, top: 0 },
      { input: `${A}/${n}.png`, left: 0, top: T }, { input: `${D}/${mode}/${n}.png`, left: W + G, top: T }]).jpeg({ quality: 72 }).toBuffer();
  fs.writeFileSync(`${OUT}/${n}.jpg`, img); console.log(n, mae, (img.length / 1024).toFixed(0) + 'KB');
}
