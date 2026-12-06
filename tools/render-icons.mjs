// Dev-only: renders the PNG icon set from the SVG sources in apps/web/public via Playwright.
// Usage: node tools/render-icons.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const pub = path.resolve('apps/web/public');
const read = (f) => fs.readFileSync(path.join(pub, f), 'utf8');
const tile = read('icons/vekt-icon-light.svg');         // rounded tile, transparent corners
const full = read('icons/vekt-icon-full.svg');          // full-bleed square: iOS rounds it itself
const maskable = read('icons/vekt-icon-maskable.svg');  // full-bleed, mark inside the 80% safe circle
const favicon = read('favicon.svg');                    // flat, heavier mark for tab sizes

const jobs = [
  ['apple-touch-icon.png', 180, full],
  ['icon-192.png', 192, tile],
  ['icon-512.png', 512, tile],
  ['icon-512-maskable.png', 512, maskable],
  ['favicon-32.png', 32, favicon],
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
