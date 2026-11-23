import { expect, type Page } from '@playwright/test';

/**
 * The map's load-in has finished: the walls are drawn, visible, and nothing is left mid-animation.
 * While `data-loadin` is pending the walls are `visibility: hidden`, so a focus() or a read-back
 * right after goto() races it. Call this first.
 */
export async function waitForMapReady(page: Page) {
  await expect(page.locator('[data-layer="base"] [data-walls] > [data-wall-id]').first()).toBeAttached();
  await expect(page.locator('[data-loadin]')).toHaveCount(0, { timeout: 8000 }); // the ink has started
  await expect(page.locator('[data-layer="base"] [data-walls]')).not.toHaveAttribute('style', /visibility/, { timeout: 8000 }); // and ended
}
