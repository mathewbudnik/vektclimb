import { expect, test } from '@playwright/test';
import { ME, mockGameOn, mockProfile } from './profile.fixture';

// /mastery-proto only exists in dev builds (import.meta.env.DEV), so this spec targets the Vite dev server
// (port E2E_DEV_PORT, default 5173, which playwright.config.ts starts) instead of the production preview the other specs use.
// The picked gym is saved per address, so it is set again here; without it the gym question covers the page.
const HELIX_BASE = process.env.HELIX_BASE_URL ?? `http://localhost:${process.env.E2E_DEV_PORT ?? 5173}`;
// Run it with HELIX=1 (playwright.config.ts then starts the dev server), or point HELIX_BASE_URL at one already running.
test.skip(process.env.HELIX !== '1' && !process.env.HELIX_BASE_URL, 'needs the dev server: run with HELIX=1');
test.use({ baseURL: HELIX_BASE, storageState: { cookies: [], origins: [{ origin: HELIX_BASE, localStorage: [{ name: 'vekt.gym', value: 'sst' }] }] } });

test.describe('Mastery Helix prototype (/mastery-proto)', () => {
  test('fixture switching, orbit -> inspect -> node sheet -> linked jump -> Back, zero console errors', async ({ page }, testInfo) => {
    test.setTimeout(90_000); // a dozen WebGL screenshots on the dev server; next to other workers it runs past 30 s
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await mockProfile(page, ME);
    await mockGameOn(page); // the shell asks the gym whether the game is on; unanswered, the dev server logs a 502
    const tag = testInfo.project.name; // 'mobile' (390x844) or 'desktop' (1920x1080)
    await page.goto('/mastery-proto?fixture=slab');

    const root = page.locator('[data-mastery-helix]');
    await expect(root).toBeVisible();
    await expect(root).toHaveAttribute('data-depth', 'orbit');
    await expect(page.locator('[data-helix-archetype]')).toHaveText('Slab specialist');
    await expect(page.locator('[data-focal-readout]')).toBeVisible();

    // Wait a moment for the 3D WebGL intro + first projection frame to settle, then test freeform XY rotation drag.
    await page.waitForTimeout(950);
    const canvasBox = (await page.locator('[data-helix-canvas]').boundingBox())!;
    await page.mouse.move(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(canvasBox.x + canvasBox.width / 2 + 70, canvasBox.y + canvasBox.height / 2 + 45, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(150);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-1-slab-orbit.png`) });

    // Switch to Power climber and verify archetype + visual state change.
    await page.locator('[data-fixture="power"]').click();
    await expect(page.locator('[data-helix-archetype]')).toHaveText('Power climber');
    await page.waitForTimeout(500);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-2-power-orbit.png`) });

    // Switch to Day 1 empty and verify Uncharted scaffold.
    await page.locator('[data-fixture="open"]').click();
    await expect(page.locator('[data-helix-archetype]')).toHaveText('Uncharted');
    // Day one: no fake rung ticker, just an invitation.
    await expect(page.locator('[data-focal-readout]')).toHaveCount(0);
    await expect(page.locator('[data-day-one-hint]')).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-3-empty-orbit.png`) });

    // Switch through the 4 additional climber archetypes and capture orbit views.
    await page.locator('[data-fixture="movement"]').click();
    await expect(page.locator('[data-helix-archetype]')).toHaveText('Movement technician');
    await page.waitForTimeout(450);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-movement-only.png`) });

    await page.locator('[data-fixture="holds"]').click();
    await expect(page.locator('[data-helix-archetype]')).toHaveText('Hold specialist');
    await page.waitForTimeout(450);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-holds-only.png`) });

    await page.locator('[data-fixture="allrounder"]').click();
    await expect(page.locator('[data-helix-archetype]')).toHaveText('All-rounder');
    await page.waitForTimeout(450);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-allrounder.png`) });

    await page.locator('[data-fixture="sniper"]').click();
    await expect(page.locator('[data-helix-archetype]')).toHaveText('All-rounder');
    await page.waitForTimeout(450);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-breakthrough.png`) });

    // Switch back to Power climber and enter Depth 2 via Terrain pillar pill (puts Overhang / Slab side on front).
    await page.locator('[data-fixture="power"]').click();
    await expect(page.locator('[data-helix-archetype]')).toHaveText('Power climber');
    await page.locator('[data-pillar-pill="terrain"]').click();
    await expect(root).toHaveAttribute('data-depth', 'inspect');
    await expect(page.locator('[data-helix-back]')).toBeVisible();

    // Ensure TabBar stays visible (not covered or overlapping weirdly on mobile).
    await expect(page.locator('nav[aria-label="Main"]')).toBeVisible();

    await page.waitForTimeout(650);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-4-power-inspect.png`) });

    // Scrub down to Rung 5 (Overhang / Sloper / Toe hook): Terrain spotlight hides Movement/Holds labels cleanly!
    await page.locator('[data-rung-scrub="5"]').click();
    await page.waitForTimeout(500);
    await expect(page.locator('[data-target="node:movement-toe-hook"]')).toBeHidden();

    const targetNode = page.locator('[data-target="node:terrain-overhang"]');
    await expect(targetNode).toBeVisible();
    await targetNode.click();

    await expect(root).toHaveAttribute('data-depth', 'node');
    await expect(page.locator('[data-sheet]')).toBeVisible();
    await expect(page.locator('[data-node-name]')).toHaveText('Overhang');
    await expect(page.locator('[data-node-rank]')).toContainText('Mastered');
    await expect(page.locator('[data-sheet]')).toContainText('Total sends');
    await expect(page.locator('[data-sheet]')).toContainText('Flash rate');
    await expect(page.locator('[data-sheet]')).toContainText('Hardest');
    await expect(page.locator('[data-sheet]')).toContainText('Goes with');
    await expect(page.locator('[data-sheet]')).not.toContainText('bridge');
    await expect(page.locator('[data-pyramid]')).toBeVisible();

    await page.waitForTimeout(550);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-5-node-sheet.png`) });

    // Jump across a "Goes with" chip (unnamed link to Heel hook).
    const linked = page.locator('[data-linked-style="movement-heel-hook"]');
    await expect(linked).toBeVisible();
    await expect(linked).toContainText('Heel hook');
    await expect(linked).toContainText('Active');
    await linked.click();
    await expect(page.locator('[data-node-name]')).toHaveText('Heel hook');

    // Back twice -> inspect -> orbit.
    await page.locator('[data-helix-back]').click();
    await expect(root).toHaveAttribute('data-depth', 'inspect');
    await expect(page.locator('[data-sheet]')).toHaveCount(0);

    await page.locator('[data-helix-back]').click();
    await expect(root).toHaveAttribute('data-depth', 'orbit');
    await expect(page.locator('[data-helix-back]')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('orbit lets the page scroll, Inspect locks it, and Back restores it', async ({ page }) => {
    await mockProfile(page, ME);
    await page.goto('/mastery-proto?fixture=slab');
    const root = page.locator('[data-mastery-helix]');
    const canvas = page.locator('[data-helix-canvas]');
    await expect(root).toHaveAttribute('data-depth', 'orbit');
    await expect(canvas).toHaveCSS('touch-action', 'pan-y');

    // A plain wheel over the helix stays in Orbit (the page scrolls instead).
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(200);
    await expect(root).toHaveAttribute('data-depth', 'orbit');

    await page.locator('[data-helix-inspect]').click();
    await expect(root).toHaveAttribute('data-depth', 'inspect');
    await expect(canvas).toHaveCSS('touch-action', 'none');
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');

    await page.locator('[data-helix-back]').click();
    await expect(root).toHaveAttribute('data-depth', 'orbit');
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('dragging still turns the helix when frames are on demand', async ({ page }) => {
      await mockProfile(page, ME);
      await page.goto('/mastery-proto?fixture=power');
      const canvas = page.locator('[data-helix-canvas]');
      await expect(canvas).toBeVisible();
      await page.waitForTimeout(600);
      const before = await canvas.screenshot();
      const box = (await canvas.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(250);
      const after = await canvas.screenshot();
      expect(after.equals(before)).toBe(false);
    });

    test('navigates cleanly under reduced motion with zero console errors', async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      page.on('pageerror', (err) => errors.push(err.message));

      await mockProfile(page, ME);
      await mockGameOn(page); // the shell asks the gym whether the game is on; unanswered, the dev server logs a 502
      await page.goto('/mastery-proto?fixture=slab');
      const root = page.locator('[data-mastery-helix]');
      await expect(root).toHaveAttribute('data-depth', 'orbit');
      await page.locator('[data-pillar-pill="terrain"]').click();
      await expect(root).toHaveAttribute('data-depth', 'inspect');
      await page.locator('[data-rung-scrub="0"]').click();
      await page.waitForTimeout(250);
      await page.locator('[data-target="node:terrain-slab"]').click();
      await expect(page.locator('[data-node-name]')).toHaveText('Slab');
      expect(errors).toEqual([]);
    });
  });
});
