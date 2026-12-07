// Dev-only: renders the iOS app icon and launch-screen tick from apps/web/public/icons via Playwright,
// the same way tools/render-icons.mjs renders the web icons.
// Usage: node tools/render-ios-assets.mjs   (then run `npm run build:ios -w apps/web`)
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const full = fs.readFileSync(path.resolve('apps/web/public/icons/vekt-icon-full.svg'), 'utf8');
// The launch screen draws its own indigo, so the tick goes on a transparent square.
const tick = full.replace(/<rect [^>]*\/>/, '');
const assets = path.resolve('apps/web/ios/App/App/Assets.xcassets');
const icon = path.join(assets, 'AppIcon.appiconset/AppIcon-1024.png');
const splash = path.join(assets, 'Splash.imageset/splash-tick.png');

const render = async (browser, svg, size, out, transparent) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const b64 = Buffer.from(svg).toString('base64');
  await page.setContent(`<body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${b64}" width="${size}" height="${size}" style="display:block">`);
  await page.screenshot({ path: out, omitBackground: transparent });
  await page.close();
};

const browser = await chromium.launch();
await render(browser, full, 1024, icon, false);
await render(browser, tick, 1024, splash, true);
await browser.close();

// App Store icons must have no alpha channel: round-trip through BMP to drop it.
const tmp = icon.replace(/\.png$/, '.bmp');
execFileSync('sips', ['-s', 'format', 'bmp', icon, '--out', tmp]);
execFileSync('sips', ['-s', 'format', 'png', tmp, '--out', icon]);
fs.rmSync(tmp);
