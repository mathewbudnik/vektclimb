// Dev-only: renders every app icon (web, iOS, Apple Watch, Android) via Playwright and sharp.
// Usage: node tools/render-icons.mjs
//
// The look (owner's pick 2026-12-17, "Finer dots"): the white 3D launch tick with solid pink sides, on deep aubergine
// with a halftone of pink dots that rises to the bottom right and glows where the tick casts its shadow. The dots are the
// welcome poster's halftone (45° screen, dot area follows darkness), drawn here on a canvas so nothing outside the repo
// is needed. Each master is drawn full-bleed at 1024 and scaled down; below about 100 px the dots blend into a gradient.
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { CENTER, FACES, SIDES } from './vekt-tick.mjs';

const INK = '#FF4FA3';        // the dots
const PAPER = '#1A0B3D';      // deep aubergine
const SIDE_FILLS = ['#E0559F', '#A82470', '#B42A78', '#7E1658'];
const FACE_END = '#F6DDEB';   // the face is white at the top left, this at the bottom right
const CELL = 15;              // dot spacing at 1024

const web = path.resolve('apps/web/public');
const ios = path.resolve('apps/web/ios/App');
const res = path.resolve('apps/web/android/app/src/main/res');

/** Draws one 1024 master in the page. `scale` is the tick's size; the shadow follows it. */
function drawMaster({ scale, INK, PAPER, SIDE_FILLS, FACE_END, CELL, CENTER, FACES, SIDES }) {
  const N = 1024;
  const tickPath = (ctx, paths) => {
    ctx.translate(512, 508);
    ctx.scale(scale, scale);
    ctx.translate(-CENTER[0], -CENTER[1]);
    return paths.map((d) => new Path2D(d));
  };
  // 1. The grey picture the dots are made from: light top left to mid grey bottom right, the tick's blurred shadow,
  //    and white under the tick itself so no dots sit there.
  const grey = document.createElement('canvas');
  grey.width = grey.height = N;
  const g = grey.getContext('2d');
  const lin = g.createLinearGradient(0, 0, N, N);
  [[0, 245], [0.25, 229], [0.5, 206], [0.75, 180], [1, 150]].forEach(([t, v]) => lin.addColorStop(t, `rgb(${v},${v},${v})`));
  g.fillStyle = lin;
  g.fillRect(0, 0, N, N);
  const k = scale / 0.7575;
  g.save();
  g.filter = `blur(${34 * k}px)`;
  g.globalAlpha = 0.9;
  g.translate(40 * k, 50 * k);
  g.fillStyle = '#000';
  tickPath(g, [...FACES, ...SIDES]).forEach((p) => g.fill(p));
  g.restore();
  g.save();
  g.fillStyle = '#fff';
  tickPath(g, [...FACES, ...SIDES]).forEach((p) => g.fill(p));
  g.restore();
  const px = g.getImageData(0, 0, N, N).data;
  const at = (x, y) => {
    const xi = Math.min(N - 1, Math.max(0, Math.round(x)));
    const yi = Math.min(N - 1, Math.max(0, Math.round(y)));
    const v = px[(yi * N + xi) * 4];
    return Math.min(255, Math.max(0, (v - 128) * 1.05 + 128));
  };
  // 2. The halftone: a 45° grid, each dot's area follows the darkness of its cell.
  const out = document.createElement('canvas');
  out.width = out.height = N;
  const o = out.getContext('2d');
  o.fillStyle = PAPER;
  o.fillRect(0, 0, N, N);
  o.fillStyle = INK;
  const c = Math.SQRT1_2;
  const rot = (u, v) => [512 + (u - v) * c, 512 + (u + v) * c];
  const R = N;
  const floor = 0.08;
  for (let v = -R; v < R; v += CELL) {
    for (let u = -R; u < R; u += CELL) {
      const [cx, cy] = rot(u + CELL / 2, v + CELL / 2);
      if (cx < -CELL || cy < -CELL || cx > N + CELL || cy > N + CELL) continue;
      const s = [rot(u, v), rot(u + CELL / 2, v), rot(u, v + CELL / 2), rot(u + CELL / 2, v + CELL / 2)];
      let d = 1 - s.reduce((a, [x, y]) => a + at(x, y), 0) / s.length / 255;
      if (d <= floor) continue;
      d = (d - floor) / (1 - floor);
      const r = CELL * 0.71 * Math.sqrt(d);
      if (r < 0.3) continue;
      o.beginPath();
      o.arc(cx, cy, r, 0, Math.PI * 2);
      o.fill();
    }
  }
  // 3. The tick on top: solid pink sides, a white face lit from the top left.
  o.save();
  const sides = tickPath(o, SIDES);
  sides.forEach((p, i) => { o.fillStyle = SIDE_FILLS[i]; o.fill(p); });
  const faceGrad = o.createLinearGradient(186, 68, 925, 1032);
  faceGrad.addColorStop(0, '#fff');
  faceGrad.addColorStop(1, FACE_END);
  o.fillStyle = faceGrad;
  FACES.forEach((d) => o.fill(new Path2D(d)));
  o.restore();
  return out.toDataURL('image/png');
}

const browser = await chromium.launch();
const page = await browser.newPage();
const master = async (scale) => {
  const url = await page.evaluate(drawMaster, { scale, INK, PAPER, SIDE_FILLS, FACE_END, CELL, CENTER, FACES, SIDES });
  return Buffer.from(url.split(',')[1], 'base64');
};
const STANDARD = await master(0.7575); // as the old icon: iOS rounds it itself
const MASKABLE = await master(0.6859); // mark inside the web's 80% safe circle
const WATCH = await master(0.62);      // the watch face is a circle
const ADAPTIVE = await master(0.5);    // Android keeps only the middle 66 of 108 dp, and may cut a circle from it
await browser.close();

const mask = (size, shape) => Buffer.from(shape === 'circle'
  ? `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`
  : `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.225}"/></svg>`);
const png = async (src, size, out, { shape, opaque } = {}) => {
  let img = sharp(src).resize(size, size, { kernel: 'lanczos3' });
  if (shape) img = sharp(await img.png().toBuffer()).composite([{ input: mask(size, shape), blend: 'dest-in' }]);
  if (opaque) img = img.removeAlpha(); // App Store icons must have no alpha channel
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await img.png({ compressionLevel: 9 }).toFile(out);
};

// Web
await png(STANDARD, 180, path.join(web, 'apple-touch-icon.png'), { opaque: true });
await png(STANDARD, 192, path.join(web, 'icon-192.png'), { shape: 'tile' });
await png(STANDARD, 512, path.join(web, 'icon-512.png'), { shape: 'tile' });
await png(MASKABLE, 512, path.join(web, 'icon-512-maskable.png'), { opaque: true });
await sharp(path.join(web, 'favicon.svg')).resize(32, 32).png().toFile(path.join(web, 'favicon-32.png'));
// iOS and Apple Watch
await png(STANDARD, 1024, path.join(ios, 'App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png'), { opaque: true });
await png(WATCH, 1024, path.join(ios, 'VEKTWatch/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png'), { opaque: true });
// Android: legacy square and round icons (48 dp), and the adaptive foreground (108 dp, full bleed over a plain colour)
for (const [dpi, f] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const dir = path.join(res, `mipmap-${dpi}`);
  await png(STANDARD, 48 * f, path.join(dir, 'ic_launcher.png'), { shape: 'tile' });
  await png(ADAPTIVE, 48 * f, path.join(dir, 'ic_launcher_round.png'), { shape: 'circle' });
  await png(ADAPTIVE, 108 * f, path.join(dir, 'ic_launcher_foreground.png'), { opaque: true });
}
console.log('icons written');
