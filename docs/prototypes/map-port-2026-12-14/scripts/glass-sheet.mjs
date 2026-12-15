import { createRequire } from 'node:module';
const require = createRequire('/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port/package.json');
const sharp = require('sharp');
const G = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port/docs/prototypes/map-port-2026-12-14/glass';
for (const shape of ['round', 'pill']) {
  const tiles = [];
  let W = 0, H = 0;
  const cells = [];
  for (const st of ['rest', 'pressed']) for (const who of ['mockup', 'kit']) { const f = `${G}/${shape}-${who}-${st}.png`; const m = await sharp(f).metadata(); cells.push({ f, who, st, w: m.width, h: m.height }); }
  const cw = Math.max(...cells.map((c) => c.w)) + 20, ch = Math.max(...cells.map((c) => c.h)) + 60;
  const comps = [];
  cells.forEach((c, i) => { const col = i % 2, row = Math.floor(i / 2); const x = col * cw, y = row * ch;
    comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="50"><rect width="100%" height="100%" fill="#000"/><text x="8" y="34" font-family="Helvetica" font-size="26" fill="#fff">${c.who === 'mockup' ? 'MOCK-UP' : 'KIT (GlassButton)'} ${c.st}</text></svg>`), left: x, top: y });
    comps.push({ input: c.f, left: x, top: y + 50 }); });
  await sharp({ create: { width: cw * 2, height: ch * 2, channels: 3, background: '#000' } }).composite(comps).png().toFile(`${G}/${shape}-side-by-side.png`);
  // diff of rest and pressed
  for (const st of ['rest', 'pressed']) { const a = await sharp(`${G}/${shape}-mockup-${st}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const b = await sharp(`${G}/${shape}-kit-${st}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    if (a.info.width !== b.info.width) { console.log(shape, st, 'size differs', a.info.width, b.info.width); continue; } let s = 0; for (let i = 0; i < a.data.length; i++) s += Math.abs(a.data[i] - b.data[i]); console.log(shape, st, 'crop MAE', (s / a.data.length).toFixed(2)); }
}
