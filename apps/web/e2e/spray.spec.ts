import { expect, test, type Page, type Route } from '@playwright/test';
import { mockAreas } from './areas.fixture';
import { mockFeed } from './crew.fixture';
import { ME } from './profile.fixture';

// Spray walls (S1) against a mocked API: the gym sheet row, a wall's photo, the staff add / upload / publish / retire flow,
// each refused write, "not available" and the signed-out screen. The test photo is drawn in the page; no image file is committed.
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const W40 = '11111111-1111-4111-8111-111111111111';
const W30 = '22222222-2222-4222-8222-222222222222';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const photo = (id = PHOTO) => ({ id, width: 1200, height: 900, version: 1 });
const wall = (id: string, name: string, angleDeg: number, over: Record<string, unknown> = {}) => ({ id, name, angleDeg, symmetric: false, status: 'published', photo: photo(), ...over });
const pageOf = (w: ReturnType<typeof wall>, over: Record<string, unknown> = {}) => ({
  gym: { slug: 'sst', name: 'Silver Street' },
  wall: w,
  canEdit: false,
  draftPhoto: null,
  angleLocked: true,
  pastCount: 0,
  reset: null,
  ...over,
});

async function serve(page: Page, me: typeof ME | null = ME) {
  await mockFeed(page);
  await mockAreas(page);
  await page.route('**/api/me?gym=*', (r) => (me ? json(r, me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me', (r) => (me ? json(r, me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
}

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  return errors;
};

/** A 1200x900 JPEG drawn in the page: coloured shapes on a grey panel. */
async function testJpeg(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 900;
    const g = c.getContext('2d')!;
    g.fillStyle = '#777';
    g.fillRect(0, 0, 1200, 900);
    ['#e33', '#38e', '#3b5', '#ea3', '#a3e'].forEach((col, i) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(150 + i * 220, 150 + (i % 2) * 300, 60, 0, Math.PI * 2);
      g.fill();
    });
    return c.toDataURL('image/jpeg', 0.9);
  });
  return Buffer.from(dataUrl.split(',')[1]!, 'base64');
}

test('climber: the gym sheet lists two walls steepest first, a wall opens its photo, no staff panel', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page);
  const photoCalls: string[] = [];
  await page.route('**/api/gyms/sst/spray-walls', (r) => json(r, { canEdit: false, canAdd: false, walls: [wall(W40, '40° wall', 40, { problemCount: 12 }), wall(W30, '30° wall', 30, { problemCount: 0 })] }));
  await page.route(`**/api/spray/walls/${W40}`, (r) => json(r, pageOf(wall(W40, '40° wall', 40))));
  await page.route(`**/api/spray/photos/${PHOTO}/problems?*`, (r) => json(r, { items: [], nextCursor: null, total: 0 }));
  await page.route(`**/api/spray/walls/${W40}/foot-rules`, (r) => json(r, { canEdit: false, presets: [] }));
  const jpeg = await testJpeg(page);
  await page.route('**/api/spray/photos/*', (r) => {
    photoCalls.push(new URL(r.request().url()).pathname);
    return r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg });
  });
  await page.goto('/');
  await page.locator('[data-open-zones]').click();
  const links = page.locator('[data-spray-walls] [data-spray-wall]');
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveText('40° wall · 40° · 12 problems');
  await expect(links.nth(1)).toHaveText('30° wall · 30° · No problems yet');
  await expect(page.locator('[data-add-spray-wall]')).toHaveCount(0);
  await page.getByRole('button', { name: '40° wall · 40° · 12 problems' }).click();
  await expect(page).toHaveURL(new RegExp(`/spray/${W40}$`));
  await expect(page.locator('[data-spray-photo]')).toHaveCount(0);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: 'Wall photo', exact: true }).click();
  await expect(page.locator('[data-spray-photo]')).toHaveAttribute('src', /^blob:/);
  expect(photoCalls).toEqual([`/api/spray/photos/${PHOTO}`]);
  await expect(page.locator('[data-set-problem]')).toBeVisible();
  await expect(page.getByText('No problems on this wall yet.')).toBeVisible();
  await expect(page.getByText('For staff')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('staff: add a wall, choose a photo, preview, publish; each refusal shows its line; retire goes back to the map', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page);
  const calls: string[] = [];
  let created = false;
  let uploaded = false;
  let published = false;
  let retired = false;
  let refuse: { status: number; error: string } | null = null;
  const current = () => wall(W40, '40° wall', 40, published ? {} : { status: 'draft', photo: null });
  await page.route('**/api/gyms/sst/spray-walls', (r) => {
    if (r.request().method() === 'POST') {
      calls.push(`POST ${r.request().postData()}`);
      if (refuse && refuse.error === 'wall_limit') return json(r, { error: 'wall_limit' }, 409);
      created = true;
      return json(r, wall(W40, '40° wall', 40, { status: 'draft', photo: null }), 201);
    }
    return json(r, { canEdit: true, canAdd: !created && !retired, walls: created && !retired ? [current()] : [] });
  });
  await page.route(`**/api/spray/walls/${W40}`, (r) => json(r, pageOf(current(), { canEdit: true, draftPhoto: uploaded && !published ? photo() : null, angleLocked: published })));
  await page.route(`**/api/spray/walls/${W40}/photo`, (r) => {
    const req = r.request();
    calls.push(`PUT ${req.headers()['content-type']} ${req.postDataBuffer()?.length ?? 0}`);
    if (refuse) return json(r, { error: refuse.error }, refuse.status);
    uploaded = true;
    return json(r, photo(), 201);
  });
  await page.route(`**/api/spray/walls/${W40}/publish`, (r) => {
    calls.push(`PUBLISH ${r.request().postData()}`);
    if (refuse) return json(r, { error: refuse.error }, refuse.status);
    published = true;
    return json(r, current());
  });
  await page.route(`**/api/spray/walls/${W40}/retire`, (r) => {
    calls.push('RETIRE');
    retired = true;
    return r.fulfill({ status: 204 });
  });
  const jpeg = await testJpeg(page);
  await page.route('**/api/spray/photos/*', (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }));

  await page.goto('/');
  await page.locator('[data-open-zones]').click();

  // 409 wall_limit on create
  refuse = { status: 409, error: 'wall_limit' };
  await page.getByRole('button', { name: 'Add a spray wall' }).click();
  await page.getByLabel('Name').fill('40° wall');
  await page.getByLabel('Angle').fill('40');
  await page.getByRole('button', { name: 'Add wall' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'This gym already has 2 spray walls. Retire one to add another.' })).toBeVisible();

  refuse = null;
  await page.getByRole('button', { name: 'Add wall' }).click();
  await expect(page).toHaveURL(new RegExp(`/spray/${W40}$`));
  const posted = calls.filter((c) => c.startsWith('POST')).map((c) => JSON.parse(c.slice(5)));
  expect(posted.at(-1)).toEqual({ name: '40° wall', angleDeg: 40, symmetric: false });
  await expect(page.getByText('For staff')).toBeVisible();

  // 413 too_large then a good upload
  refuse = { status: 413, error: 'too_large' };
  await page.locator('input[type=file]:not([capture])').setInputFiles({ name: 'wall.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(page.getByRole('alert').filter({ hasText: 'This photo is too big. Try another one.' })).toBeVisible();
  refuse = null;
  await page.locator('input[type=file]:not([capture])').setInputFiles({ name: 'wall.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(page.locator('[data-draft-photo]')).toBeVisible();
  await expect(page.getByText(/Check the photo shows only the wall/)).toBeVisible();
  const puts = calls.filter((c) => c.startsWith('PUT'));
  const [, type, size] = puts.at(-1)!.split(' ');
  expect(type).toBe('image/jpeg');
  expect(Number(size)).toBeGreaterThan(0);
  expect(Number(size)).toBeLessThan(1_500_000);

  // 409 no_photo then publish
  refuse = { status: 409, error: 'no_photo' };
  await page.getByRole('button', { name: 'Publish this photo' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Upload a photo first.' })).toBeVisible();
  refuse = null;
  await page.getByRole('button', { name: 'Publish this photo' }).click();
  await expect(page.getByText('Published. Climbers signed in to VEKT can see it.')).toBeVisible();
  expect(calls).toContain(`PUBLISH {"photoId":"${PHOTO}"}`);

  // retire
  await page.getByRole('button', { name: 'Retire this wall' }).click();
  await page.getByRole('group', { name: 'Retire this wall' }).getByRole('button', { name: 'Retire', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(calls).toContain('RETIRE');
  expect(errors).toEqual([]);
});

test('an unknown wall says it is not available', async ({ page }) => {
  await serve(page);
  await page.route('**/api/spray/walls/*', (r) => json(r, { error: 'not_found' }, 404));
  await page.goto('/spray/99999999-9999-4999-8999-999999999999');
  await expect(page.getByText("This spray wall isn't available.")).toBeVisible();
});

test('signed out: no Spray walls row, and a wall asks for sign in', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page, null);
  await page.route('**/api/gyms/sst/spray-walls', (r) => json(r, { error: 'unauthorized' }, 401));
  await page.route('**/api/spray/walls/*', (r) => json(r, { error: 'unauthorized' }, 401));
  await page.goto('/');
  await page.locator('[data-open-zones]').click().catch(() => undefined);
  await expect(page.getByText('Spray walls')).toHaveCount(0);
  await page.goto(`/spray/${W40}`);
  await expect(page.getByText('Sign in to see this spray wall.')).toBeVisible();
  expect(errors).toEqual([]);
});
