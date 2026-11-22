// Dev-only: renders apps/web/public/icons/vekt-icon-light.svg to the PNG set via Playwright.
// Usage: node tools/render-icons.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const pub = path.resolve('apps/web/public');
const light = fs.readFileSync(path.join(pub, 'icons/vekt-icon-light.svg'), 'utf8');
// Full-bleed variant: square solid tile, no border, so iOS / maskable masks have no transparent corners.
const fullBleed = light.replace(/<rect x="8"[^>]*\/>/, '<rect width="512" height="512" fill="#F4F3EE"/>');

const jobs = [
  ['apple-touch-icon.png', 180, fullBleed],
  ['icon-192.png', 192, light],
  ['icon-512.png', 512, light],
  ['icon-512-maskable.png', 512, fullBleed],
  ['favicon-32.png', 32, light],
];

const browser = await chromium.launch();
for (const [name, size, svg] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const b64 = Buffer.from(svg).toString('base64');
  await page.setContent(`<body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${b64}" width="${size}" height="${size}" style="display:block">`);
  await page.screenshot({ path: path.join(pub, name), omitBackground: true });
  await page.close();
}
await browser.close();
