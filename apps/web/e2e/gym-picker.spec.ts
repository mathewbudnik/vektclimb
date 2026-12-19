import { expect, test, type Page } from '@playwright/test';
import { gymFixture } from './crew.fixture';
import { waitForMapReady } from './ready';

// The gym picker in the map app bar. APIs are mocked: sst, and a memorial payload whose Portside is called Dome.
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const sst = JSON.parse(gymFixture);
const memorial = {
  ...sst,
  gym: { ...sst.gym, slug: 'memorial', name: 'Memorial City' },
  walls: sst.walls.map((w: { name: string }) => (w.name === 'Portside' ? { ...w, name: 'Dome' } : w)),
};

async function serve(page: Page) {
  await page.route('**/api/me?gym=*', (r) => r.fulfill(json({ error: 'unauthorized' }, 401)));
  await page.route('**/api/gyms/sst', (r) => r.fulfill(json(sst)));
  await page.route('**/api/gyms/memorial', (r) => r.fulfill(json(memorial)));
  await page.route('**/api/gyms/katy', (r) => r.fulfill(json({ error: 'gym_not_found' }, 404)));
  await page.route('**/api/gyms/*/crews', (r) => r.fulfill(json({ crews: [] })));
  await page.route('**/api/gyms/*/state', (r) => r.fulfill(json({ layers: [], asOf: Date.now() })));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
}

const wall = (page: Page, name: string) => page.locator(`[data-layer="base"] [data-walls] > [data-wall-id][aria-label^="${name},"]`);

  test('picker opens, lists the two playable gyms with current ticked', async ({ page }) => {
    await serve(page);
    await page.goto('/');
    const button = page.getByRole('button', { name: 'Gym: Silver Street, change' });
    await expect(button).toBeVisible();
    await button.click();
    const sheet = page.getByRole('dialog', { name: 'Choose your gym' });
    await expect(sheet).toBeVisible();
    const rows = sheet.getByRole('radio');
    await expect(rows).toHaveCount(2);
    await expect(sheet.getByRole('radio', { name: 'Silver Street' })).toBeChecked();
    await expect(sheet.getByRole('radio', { name: 'Memorial City' })).not.toBeChecked();
    await expect(sheet.getByRole('radio', { name: 'Katy' })).toHaveCount(0); // not seeded yet
    // Polled: the menu scales up from its button as it opens.
    for (let i = 0; i < 2; i++) await expect.poll(async () => (await rows.nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(sheet.getByRole('radio', { name: 'Silver Street' })).toBeFocused();
    await page.screenshot({ path: `test-results/gym-picker-open-${test.info().project.name}.png` });
  });

  test('choosing Memorial City redraws the map with Memorial walls', async ({ page }) => {
    await serve(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(wall(page, 'Pearl Portside')).toHaveCount(1);
    await page.getByRole('button', { name: 'Gym: Silver Street, change' }).click();
    await page.getByRole('radio', { name: 'Memorial City' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
    await expect(page.getByRole('button', { name: 'Gym: Memorial City, change' })).toBeFocused();
    await expect(wall(page, 'Dome')).toHaveCount(1);
    await expect(wall(page, 'Portside')).toHaveCount(0);
    await page.screenshot({ path: `test-results/gym-picker-memorial-${test.info().project.name}.png` });
  });

  test('Escape and backdrop close without change', async ({ page }) => {
    await serve(page);
    await page.goto('/');
    const button = page.getByRole('button', { name: 'Gym: Silver Street, change' });
    await button.click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(button).toBeFocused();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Silver Street');
    await button.click();
    await page.mouse.click((page.viewportSize()!.width) / 2, 8);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(button).toBeFocused();
    expect(await page.evaluate(() => localStorage.getItem('vekt.gym'))).toBe('sst');
  });

  test('choice survives reload', async ({ page }) => {
    await serve(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Gym: Silver Street, change' }).click();
    await page.getByRole('radio', { name: 'Memorial City' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
    await waitForMapReady(page);
    await expect(wall(page, 'Dome')).toHaveCount(1);
  });

  test('picking a gym clears a stale ?gym= so reload keeps the pick', async ({ page }) => {
    await serve(page);
    await page.goto('/?gym=sst&keep=1');
    await page.getByRole('button', { name: 'Gym: Silver Street, change' }).click();
    await page.getByRole('radio', { name: 'Memorial City' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
    await expect.poll(() => new URL(page.url()).searchParams.has('gym')).toBe(false);
    expect(new URL(page.url()).searchParams.get('keep')).toBe('1');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
    expect(new URL(page.url()).searchParams.has('gym')).toBe(false);
  });

  test('the page heading names only the gym, sheet open or closed', async ({ page }) => {
    await serve(page);
    await page.goto('/');
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveAccessibleName('Gym: Silver Street, change');
    await page.getByRole('button', { name: 'Gym: Silver Street, change' }).click();
    await expect(page.getByRole('dialog', { name: 'Choose your gym' })).toBeVisible();
    await expect(heading).toHaveAccessibleName('Gym: Silver Street, change');
    await expect(heading.getByRole('dialog')).toHaveCount(0);
  });

