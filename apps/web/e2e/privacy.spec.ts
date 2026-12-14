import { expect, test, type Page, type Route } from '@playwright/test';

// Settings → Privacy against a mocked API: the switch posts {showName} and rolls back when the save fails.
const json = (r: Route, body: unknown, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function mockApi(page: Page, failPrivacy = false) {
  const posts: unknown[] = [];
  let showName = true;
  await page.route('**/api/auth/providers', (r) => json(r, { google: false, magicLink: false, preview: true }));
  await page.route('**/api/me?gym=*', (r) =>
    json(r, {
      id: 'u1',
      displayName: 'Moss Back',
      birthYear: 1990,
      profileComplete: true, termsAccepted: true,
      tier: { tier: 'BASE', provisional: true },
      kaya: { linked: false },
      crewId: null,
      showName,
      grade: { consistent: null, hardest: null },
    }),
  );
  await page.route('**/api/me/privacy', (r) => {
    posts.push(r.request().postDataJSON());
    if (failPrivacy) return json(r, { error: 'failed' }, 500);
    showName = (r.request().postDataJSON() as { showName: boolean }).showName;
    return json(r, { ok: true });
  });
  return posts;
}

test('the Privacy switch turns the name off and posts showName false', async ({ page }) => {
  const posts = await mockApi(page);
  await page.goto('/settings');
  const toggle = page.getByRole('switch', { name: 'Show my name to everyone' });
  await expect(toggle).toBeChecked();
  await expect(page.getByText('When off, people outside your crew see "A climber". Your sends count the same.')).toBeVisible();

  await toggle.click();
  await expect(toggle).not.toBeChecked();
  expect(posts).toEqual([{ showName: false }]);

  await toggle.click();
  await expect(toggle).toBeChecked();
  expect(posts).toEqual([{ showName: false }, { showName: true }]);
});

test('a failed save rolls the switch back', async ({ page }) => {
  await mockApi(page, true);
  await page.goto('/settings');
  const toggle = page.getByRole('switch', { name: 'Show my name to everyone' });
  await toggle.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t save' })).toBeVisible();
  await expect(toggle).toBeChecked();
});

test('the switch takes a tap 6 px above its drawn edge (44 px hit area)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const posts = await mockApi(page);
  await page.goto('/settings');
  const toggle = page.getByRole('switch', { name: 'Show my name to everyone' });
  await toggle.scrollIntoViewIfNeeded(); // Privacy sits below the fold now, and a mouse click at a point does not scroll
  const b = (await toggle.boundingBox())!;
  expect(b.y - 6).toBeGreaterThan(0);
  expect(b.y - 6).toBeLessThan(844);
  await page.mouse.click(b.x + b.width / 2, b.y - 6);
  await expect(toggle).not.toBeChecked();
  expect(posts).toEqual([{ showName: false }]);
});
