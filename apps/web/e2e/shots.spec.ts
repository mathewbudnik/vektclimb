import { test } from '@playwright/test';

// Checkpoint screenshots. Opt-in so routine e2e runs don't rewrite committed images:
//   SHOTS=1 npx playwright test shots
const TABS = [
  { slug: 'map', path: '/' },
  { slug: 'stack', path: '/stack' },
  { slug: 'crew', path: '/crew' },
  { slug: 'profile', path: '/profile' },
];

test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

for (const tab of TABS) {
  test(`shot ${tab.slug}`, async ({ page }, info) => {
    const { width, height } = page.viewportSize()!;
    await page.goto(tab.path);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400); // let the tab indicator and theme fade settle
    await page.screenshot({ path: `docs/checkpoints/shots/01-shell-${tab.slug}-${width}x${height}.png` });
    info.annotations.push({ type: 'shot', description: `${tab.slug} ${width}x${height}` });
  });
}
