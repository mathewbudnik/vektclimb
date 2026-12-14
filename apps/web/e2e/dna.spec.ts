import { expect, test, type Page } from '@playwright/test';
import { ME, PROGRESS, mockGameOn, mockProfile } from './profile.fixture';
import { MADE_UP_DNA } from '../src/profile/dna/fixtures';

// CLIMBER DNA on You (spec 2026-12-03 section 5): style name, top three, the 3D cable DNA, unravel into bars.
// All data is mocked with the made-up climber from the Blender renders.

const dna = (page: Page) => page.locator('[data-climber-dna]');

const consoleErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Endpoints this spec doesn't mock answer 502 from the preview server; those are not the DNA's errors.
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  return errors;
};

test('the DNA turns on You, unravels into bars, says a skill\'s next step, and winds back up', async ({ page }, testInfo) => {
  const errors = consoleErrors(page);
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(page.locator('[data-dna-style]')).toHaveText('Undertow');
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'helix');
  await expect(page.locator('[data-dna-helix] canvas')).toBeVisible();
  await expect(page.locator('[data-dna-card]')).toContainText('Strongest pair: Overhang + Heel hook, V5');
  await page.waitForTimeout(800);
  await page.screenshot({ path: testInfo.outputPath('dna-helix.png'), fullPage: false });

  await page.locator('[data-dna-helix]').click();
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'bars');
  await expect(page.locator('[data-dna-bar]')).toHaveCount(18);
  await page.locator('[data-dna-bar="holds-crimp"]').click();
  // Crimp's links stay at full strength; the card names them.
  await expect(page.locator('[data-dna-bar="terrain-overhang"]')).toHaveAttribute('data-dna-linked', 'true');
  await expect(page.locator('[data-dna-bar="terrain-slab"]')).not.toHaveAttribute('data-dna-linked');
  await expect(page.locator('[data-dna-card-links]')).toContainText('Overhang at V4');
  await expect(page.locator('[data-dna-card]')).toContainText('Crimp V4');
  await expect(page.locator('[data-dna-card]')).toContainText('Best send V5. 2 of 3 V5 sends to reach Crimp V5.');
  await page.locator('[data-dna-card]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('dna-bars.png'), fullPage: true });

  await page.locator('[data-dna-wind]').click();
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'helix');
  await page.locator('[data-dna-helix]').click();
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'bars');
  await page.keyboard.press('Escape');
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'helix');
  expect(errors).toEqual([]);
});

test('without WebGL the bars show on their own and the page never breaks', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      if (kind.startsWith('webgl')) return null;
      return (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'bars');
  await expect(page.locator('[data-dna-bar]')).toHaveCount(18);
  await expect(page.locator('[data-dna-wind]')).toHaveCount(0);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('before ten tagged sends the DNA is still forming', async ({ page }) => {
  await mockProfile(page, ME, PROGRESS, { ...MADE_UP_DNA, state: 'forming', style: null, taggedSends: 4 });
  await page.goto('/profile');
  await expect(page.locator('[data-dna-style]')).toHaveText('Still forming');
  await expect(page.locator('[data-dna-note]')).toHaveText('4 of 10 tagged sends');
});

test('a DNA server error offers a retry and the rest of You still shows', async ({ page }) => {
  await mockProfile(page, ME, PROGRESS, 500);
  await mockGameOn(page);
  await page.goto('/profile');
  await expect(page.getByText("Your DNA didn't load.")).toBeVisible();
  await expect(page.locator('[data-level]')).toHaveText('Level 7 in Core · 480 XP to level 8');
});

test('signed out on a wide screen without WebGL, the example DNA shows as bars instead of breaking', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      if (kind.startsWith('webgl')) return null;
      return (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
  await mockProfile(page, null);
  await page.goto('/profile');
  await expect(page.locator('[data-climber-dna]')).toHaveAttribute('data-dna-view', 'bars');
  await expect(page.locator('[data-dna-wind]')).toHaveCount(0);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
});
