// Dev-only: draws the launch screen (iOS and Android) via Playwright and sharp: the app icon's picture on a phone-shaped
// page (owner's pick 2026-12-18). The app icons are rendered by tools/render-icons.mjs, whose colours and dots these are.
// Usage: node tools/render-launch.mjs   (then `npm run build:ios -w apps/web`)
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import path from 'node:path';
import { CENTER, FACES, SIDES } from './vekt-tick.mjs';

/** Draws the 1290 x 2796 master in the page. */
function drawLaunch({ CENTER, FACES, SIDES }) {
  const [W, H, CELL] = [1290, 2796, 19];
  const canvas = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return [c, c.getContext('2d')];
  };
  const toTick = (ctx) => {
    ctx.translate(W / 2, H / 2);
    ctx.scale(0.62, 0.62);
    ctx.translate(-CENTER[0], -CENTER[1]);
  };
  const fillTick = (ctx) => [...FACES, ...SIDES].forEach((d) => ctx.fill(new Path2D(d)));
  // 1. The grey picture the dots are made from: light at the top, darker to the bottom right, the tick's blurred shadow,
  //    and white under the tick itself.
  const [, g] = canvas();
  const lin = g.createLinearGradient(0, 0, W, H);
  [[0, 250], [0.35, 236], [0.6, 212], [0.8, 184], [1, 146]].forEach(([t, v]) => lin.addColorStop(t, `rgb(${v},${v},${v})`));
  g.fillStyle = lin;
  g.fillRect(0, 0, W, H);
  g.save();
  g.filter = 'blur(38px)';
  g.globalAlpha = 0.9;
  g.translate(36, 46);
  g.fillStyle = '#000';
  toTick(g);
  fillTick(g);
  g.restore();
  g.fillStyle = '#fff';
  toTick(g);
  fillTick(g);
  const px = g.getImageData(0, 0, W, H).data;
  // 2. Pink dots on a 45° grid; each dot's area follows the darkness under it.
  const [out, o] = canvas();
  o.fillStyle = '#1A0B3D';
  o.fillRect(0, 0, W, H);
  o.fillStyle = '#FF4FA3';
  const c = Math.SQRT1_2;
  for (let v = -H; v < H; v += CELL) {
    for (let u = -H; u < H; u += CELL) {
      const x = W / 2 + (u - v) * c;
      const y = H / 2 + (u + v) * c;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const d = (1 - px[((y | 0) * W + (x | 0)) * 4] / 255 - 0.08) / 0.92;
      if (d <= 0) continue;
      o.beginPath();
      o.arc(x, y, CELL * 0.71 * Math.sqrt(d), 0, Math.PI * 2);
      o.fill();
    }
  }
  // 3. The tick on top, as on the icon.
  toTick(o);
  SIDES.forEach((d, i) => { o.fillStyle = ['#E0559F', '#A82470', '#B42A78', '#7E1658'][i]; o.fill(new Path2D(d)); });
  const face = o.createLinearGradient(186, 68, 925, 1032);
  face.addColorStop(0, '#fff');
  face.addColorStop(1, '#F6DDEB');
  o.fillStyle = face;
  FACES.forEach((d) => o.fill(new Path2D(d)));
  return out.toDataURL('image/png');
}

const browser = await chromium.launch();
const url = await (await browser.newPage()).evaluate(drawLaunch, { CENTER, FACES, SIDES });
await browser.close();
const master = Buffer.from(url.split(',')[1], 'base64');

const write = (w, h, out) => sharp(master).resize(w, h, { fit: 'cover' }).removeAlpha().png({ palette: true, colours: 128 }).toFile(path.resolve('apps/web', out));
await write(1290, 2796, 'ios/App/App/Assets.xcassets/Splash.imageset/splash.png');
const res = 'android/app/src/main/res';
await write(480, 320, `${res}/drawable/splash.png`);
for (const [dpi, w, h] of [['mdpi', 320, 480], ['hdpi', 480, 800], ['xhdpi', 720, 1280], ['xxhdpi', 960, 1600], ['xxxhdpi', 1280, 1920]]) {
  await write(w, h, `${res}/drawable-port-${dpi}/splash.png`);
  await write(h, w, `${res}/drawable-land-${dpi}/splash.png`);
}
console.log('launch screens written');
