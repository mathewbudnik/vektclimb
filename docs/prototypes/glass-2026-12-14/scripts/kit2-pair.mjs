// Two stills side by side under their labels, as one JPEG under 400 KB (glass swarm wave 2, kit2): mock-up left and
// build right, or before left and after right.
//   node kit2-pair.mjs <left.png> <right.png> <out.jpg> "<left label>" "<right label>" [x,y,w,h crop in image pixels]
// A file may carry its own crop as file.png@x,y,w,h (a pane cut out of an earlier composite).
import { createRequire } from 'node:module';
import fs from 'node:fs';

const sharp = createRequire('/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-kit2/package.json')('sharp');
const [left, right, out, la, lb, crop] = process.argv.slice(2);
const GAP = 24;
const HEAD = 64;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const pane = async (arg) => {
  const [file, own] = arg.split('@');
  let img = sharp(file);
  if (own ?? crop) {
    const [left, top, width, height] = (own ?? crop).split(',').map(Number);
    img = img.extract({ left, top, width, height });
  }
  const buf = await img.png().toBuffer();
  const { width, height } = await sharp(buf).metadata();
  return { buf, width, height };
};
const [A, B] = await Promise.all([pane(left), pane(right)]);
const W = A.width + GAP + B.width;
const H = HEAD + Math.max(A.height, B.height);
const label = (text, x) => `<text x="${x}" y="42" font-family="Helvetica, Arial, sans-serif" font-size="28" font-weight="600" fill="#F2F2F3">${esc(text)}</text>`;
const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${HEAD}">${label(la, 8)}${label(lb, A.width + GAP + 8)}</svg>`);
const base = sharp({ create: { width: W, height: H, channels: 3, background: '#0B0B0D' } }).composite([
  { input: svg, left: 0, top: 0 },
  { input: A.buf, left: 0, top: HEAD },
  { input: B.buf, left: A.width + GAP, top: HEAD },
]);
const flat = await base.png().toBuffer();
for (const quality of [82, 72, 62, 52]) {
  await sharp(flat).jpeg({ quality, mozjpeg: true }).toFile(out);
  if (fs.statSync(out).size < 400 * 1024) break;
}
console.log(`${out} ${W}x${H} ${Math.round(fs.statSync(out).size / 1024)} KB`);
