// Dev-only: renders the iOS launch-screen tick via Playwright. The app icons (iOS, Apple Watch, web, Android) are
// rendered by tools/render-icons.mjs.
// Usage: node tools/render-ios-assets.mjs   (then run `npm run build:ios -w apps/web`)
import { chromium } from '@playwright/test';
import path from 'node:path';
import { tickSvg } from './vekt-tick.mjs';

// The launch screen draws its own indigo, so the tick goes on a transparent square, with the indigo sides it has had
// since 2026-12-06 (the launch screen has not moved to the 2026-12-17 pink icon yet).
const tick = tickSvg({ sides: ['#8054cb', '#5e29b1', '#6431b5', '#490fa1'] });
const assets = path.resolve('apps/web/ios/App/App/Assets.xcassets');
const splash = path.join(assets, 'Splash.imageset/splash-tick.png');

const render = async (browser, svg, size, out, transparent) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const b64 = Buffer.from(svg).toString('base64');
  await page.setContent(`<body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${b64}" width="${size}" height="${size}" style="display:block">`);
  await page.screenshot({ path: out, omitBackground: transparent });
  await page.close();
};

const browser = await chromium.launch();
await render(browser, tick, 1024, splash, true);
await browser.close();

