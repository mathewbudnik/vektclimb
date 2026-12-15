import { createRequire } from 'node:module';
const require = createRequire('/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port/package.json');
const sharp = require('sharp');
const A = '/Users/mathewbudnik/vektclimb/.claude/worktrees/e2e-main/docs/prototypes/halftone-map-2026-12-14/shots';
const D = '/private/tmp/claude-501/s/093841890009/scratchpad/mp';
import fs from 'node:fs';
const names = fs.readdirSync(D + '/' + (process.env.DIR||'gpu')).map((f) => f.replace('.png', ''));
const load = async (p) => { const { data, info } = await sharp(p).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
const out = [];
for (const n of names) {
  const a = await load(`${A}/${n}.png`);
  const row = { n };
  for (const m of (process.env.MODES||'gpu,sw').split(',')) {
    const b = await load(`${D}/${m}/${n}.png`);
    if (a.w !== b.w || a.h !== b.h) { row[m] = 'size'; continue; }
    let sum = 0, big = 0; const N = a.w * a.h;
    for (let i = 0; i < N; i++) { let mx = 0; for (let c = 0; c < 3; c++) { const d = Math.abs(a.data[i * 3 + c] - b.data[i * 3 + c]); sum += d; if (d > mx) mx = d; } if (mx > 16) big++; }
    row[m] = { mae: +(sum / (N * 3)).toFixed(3), pctOver16: +(100 * big / N).toFixed(2) };
  }
  out.push(row);
}
for (const r of out) console.log(r.n.padEnd(34), JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k])=>k!=='n'))));
