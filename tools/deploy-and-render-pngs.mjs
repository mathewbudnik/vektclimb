import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const SUITE_DIR = path.resolve('docs/brand/suite');
const TARGET_DIR = path.resolve('apps/web/public/assets/sprites/vekt_marks');
fs.mkdirSync(TARGET_DIR, { recursive: true });

// Collect all SVGs
const svgFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name.endsWith('.svg')) {
      svgFiles.push(full);
    }
  }
}
walk(SUITE_DIR);

console.log(`Found ${svgFiles.length} SVG files to deploy and rasterize to PNG...`);

const browser = await chromium.launch();

for (const svgPath of svgFiles) {
  const filename = path.basename(svgPath);
  const destSvg = path.join(TARGET_DIR, filename);
  fs.copyFileSync(svgPath, destSvg);

  // Determine dimensions (empty states are 600x400, rest are 512x512)
  const is600x400 = filename.startsWith('empty_');
  const width = is600x400 ? 600 : 512;
  const height = is600x400 ? 400 : 512;

  const pngName = filename.replace('.svg', '.png');
  const destPng = path.join(TARGET_DIR, pngName);

  const svgContent = fs.readFileSync(svgPath, 'utf8');
  const b64 = Buffer.from(svgContent).toString('base64');

  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`
    <!doctype html>
    <html style="margin:0;padding:0;background:transparent;">
    <body style="margin:0;padding:0;background:transparent;overflow:hidden;">
      <img src="data:image/svg+xml;base64,${b64}" width="${width}" height="${height}" style="display:block;margin:0;padding:0;">
    </body>
    </html>
  `);

  await page.screenshot({ path: destPng, omitBackground: true });
  await page.close();
}

await browser.close();
console.log(`Successfully deployed and rendered ${svgFiles.length} PNGs to ${TARGET_DIR}`);
