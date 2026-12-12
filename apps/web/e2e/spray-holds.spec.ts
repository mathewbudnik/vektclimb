import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { mockAreas } from './areas.fixture';
import { mockFeed } from './crew.fixture';
import { ME } from './profile.fixture';

// The spray wall hold editor (S2) against a mocked API: staff place, reshape, delete and save holds, the refused saves, the unsaved-work
// restore, and the climber's zoomable photo. The photo is drawn in the page; no image file is committed.
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const WALL = '11111111-1111-4111-8111-111111111111';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const W = 1200;
const H = 900;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Hold = { id: string; points: number[][] };
type Put = { baseVersion: number; holds: Hold[] };

const wallPage = (canEdit: boolean) => ({
  gym: { slug: 'sst', name: 'Silver Street' },
  wall: { id: WALL, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: PHOTO, width: W, height: H, version: 1 } },
  canEdit,
  draftPhoto: null,
  angleLocked: true,
  pastCount: 0,
  reset: null,
});

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};

async function testJpeg(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(([w, h]) => {
    const c = document.createElement('canvas');
    c.width = w!;
    c.height = h!;
    const g = c.getContext('2d')!;
    g.fillStyle = '#777';
    g.fillRect(0, 0, w!, h!);
    ['#e33', '#38e', '#3b5', '#ea3', '#a3e'].forEach((col, i) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(150 + i * 220, 150 + (i % 2) * 300, 60, 0, Math.PI * 2);
      g.fill();
    });
    return c.toDataURL('image/jpeg', 0.9);
  }, [W, H]);
  return Buffer.from(dataUrl.split(',')[1]!, 'base64');
}

/** The mocked wall, photo and hold routes. `puts` collects every PUT body; `next` answers the following PUT instead of saving it. */
async function serve(page: Page, opts: { staff: boolean; me?: typeof ME | null }) {
  await mockFeed(page);
  await mockAreas(page);
  const me = opts.me === undefined ? ME : opts.me;
  await page.route('**/api/me?gym=*', (r) => (me ? json(r, me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me', (r) => (me ? json(r, me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  await page.route(`**/api/spray/walls/${WALL}`, (r) => json(r, wallPage(opts.staff)));
  const jpeg = await testJpeg(page);
  await page.route(`**/api/spray/photos/${PHOTO}`, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }));
  const server = { version: 0, holds: [] as Hold[], puts: [] as Put[], next: null as { status: number; body: unknown } | null };
  await page.route(`**/api/spray/photos/${PHOTO}/holds`, (r) => {
    const req = r.request();
    if (req.method() === 'PUT') {
      const body = JSON.parse(req.postData() ?? '{}') as Put;
      server.puts.push(body);
      if (server.next) {
        const n = server.next;
        server.next = null;
        return json(r, n.body, n.status);
      }
      server.version += 1;
      server.holds = body.holds;
      return json(r, { photoId: PHOTO, width: W, height: H, version: server.version, editable: true, holds: server.holds });
    }
    return json(r, { photoId: PHOTO, width: W, height: H, version: server.version, editable: opts.staff, holds: server.holds });
  });
  return server;
}

const viewer = (page: Page) => page.locator('[data-photo-viewer]');
const count = (page: Page) => page.locator('[data-hold-count]');
const layerScale = (page: Page) =>
  page.locator('[data-spray-photo]').evaluate((img) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(img.parentElement!).transform);
    return { k: m.a, x: m.e, y: m.f };
  });

async function openEditor(page: Page) {
  await page.goto(`/spray/${WALL}`);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.locator('[data-menu-row="holds"]').click();
  await expect(page).toHaveURL(new RegExp(`/spray/${WALL}/holds$`));
  await expect(viewer(page)).toHaveAttribute('data-photo-viewer', 'view');
  await expect(page.locator('[data-spray-photo]')).toBeVisible();
}
const editMode = (page: Page) => page.getByRole('radio', { name: 'Edit' }).click();

/** Where the photo is on screen right now. */
async function photoBox(page: Page) {
  const b = await page.locator('[data-spray-photo]').boundingBox();
  if (!b) throw new Error('no photo box');
  return b;
}

/** Zoom in with the button until the photo is at least `k` screen px per photo px. */
async function zoomTo(page: Page, k: number) {
  for (let i = 0; i < 6 && (await layerScale(page)).k < k; i++) {
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.waitForTimeout(220);
  }
}

/** One touch, as the pointer events a finger sends. */
async function touch(page: Page, id: number, type: 'pointerdown' | 'pointermove' | 'pointerup', x: number, y: number) {
  await page.dispatchEvent('[data-photo-viewer]', type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true });
}
async function centreOf(el: Locator) {
  const b = await el.boundingBox();
  if (!b) throw new Error('no box');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
}

test('staff: View adds nothing, Edit places 50 holds on a grid, Save sends them once with version 0', async ({ page }) => {
  const errors = collectErrors(page);
  const server = await serve(page, { staff: true });
  await openEditor(page);
  const b = await photoBox(page);
  await expect(count(page)).toHaveText(/^0 holds/);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(count(page)).toHaveText(/^0 holds/);

  await editMode(page);
  // 10 across, 5 down, inside the photo as it is drawn: wide enough apart that no tap lands on a neighbour's outline or handles.
  // The photo is measured again before every tap: the selected hold's button row makes the viewer shorter and the photo moves up.
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 10; col++) {
      const now = await photoBox(page);
      await page.mouse.click(now.x + now.width * (0.05 + (0.9 * col) / 9), now.y + now.height * (0.12 + (0.76 * row) / 4));
    }
  await expect(count(page)).toHaveText(/^50 holds/);
  await expect(page.locator('[data-hold]')).toHaveCount(50);

  await page.locator('[data-save]').click();
  await expect(page.locator('[data-save]')).toHaveText('Saved');
  expect(server.puts).toHaveLength(1);
  const put = server.puts[0]!;
  expect(put.baseVersion).toBe(0);
  expect(put.holds).toHaveLength(50);
  expect(new Set(put.holds.map((h) => h.id)).size).toBe(50);
  for (const h of put.holds) {
    expect(h.id).toMatch(UUID);
    expect(h.points.length).toBeGreaterThanOrEqual(3);
    for (const p of h.points)
      for (const n of p) {
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(1);
        expect(String(n).split('.')[1]?.length ?? 0).toBeLessThanOrEqual(4);
      }
  }
  expect(errors).toEqual([]);
});

test('pinch with two pointers zooms and adds no hold; a one-finger drag after zooming pans', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page, { staff: true });
  await openEditor(page);
  await editMode(page);
  const c = await centreOf(viewer(page));
  const k0 = (await layerScale(page)).k;

  await touch(page, 1, 'pointerdown', c.x - 30, c.y);
  await touch(page, 2, 'pointerdown', c.x + 30, c.y);
  for (const d of [45, 60, 80, 100]) {
    await touch(page, 1, 'pointermove', c.x - d, c.y);
    await touch(page, 2, 'pointermove', c.x + d, c.y);
  }
  await touch(page, 1, 'pointerup', c.x - 100, c.y);
  await touch(page, 2, 'pointerup', c.x + 100, c.y);
  const zoomed = await layerScale(page);
  expect(zoomed.k).toBeGreaterThan(k0 * 1.8);
  await expect(count(page)).toHaveText(/^0 holds/);

  await touch(page, 1, 'pointerdown', c.x, c.y);
  for (const d of [20, 40, 60]) await touch(page, 1, 'pointermove', c.x + d, c.y + d / 2);
  await touch(page, 1, 'pointerup', c.x + 60, c.y + 30);
  const panned = await layerScale(page);
  expect(panned.k).toBeCloseTo(zoomed.k, 5);
  expect(Math.abs(panned.x - zoomed.x) + Math.abs(panned.y - zoomed.y)).toBeGreaterThan(20);
  await expect(count(page)).toHaveText(/^0 holds/);
  expect(errors).toEqual([]);
});

test('a point drag is undone; Delete hold then Undo brings back the same id, which the next save sends', async ({ page }) => {
  const errors = collectErrors(page);
  const server = await serve(page, { staff: true });
  await openEditor(page);
  await editMode(page);
  await zoomTo(page, 1);
  const c = await centreOf(viewer(page));
  await page.mouse.click(c.x, c.y - 40);
  await expect(count(page)).toHaveText(/^1 hold/);
  const hold = page.locator('[data-hold]');
  const id = (await hold.getAttribute('data-hold'))!;
  const before = await hold.locator('polygon').first().getAttribute('points');

  const handle = await centreOf(page.locator('[data-hold-point="0"] circle').last());
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(handle.x + 6, handle.y - 6, { steps: 4 });
  await page.mouse.move(handle.x + 10, handle.y - 10, { steps: 4 });
  await page.mouse.up();
  await expect(hold.locator('polygon').first()).not.toHaveAttribute('points', before!);
  await page.locator('[data-undo]').click();
  await expect(hold.locator('polygon').first()).toHaveAttribute('points', before!);

  await page.getByRole('button', { name: 'Delete hold' }).click();
  await expect(count(page)).toHaveText(/^0 holds/);
  await page.locator('[data-undo]').click();
  await expect(count(page)).toHaveText(/^1 hold/);
  await expect(page.locator(`[data-hold="${id}"]`)).toHaveCount(1);
  await page.locator('[data-save]').click();
  await expect(page.locator('[data-save]')).toHaveText('Saved');
  expect(server.puts.at(-1)!.holds.map((h) => h.id)).toEqual([id]);
  expect(errors).toEqual([]);
});

test('a 409 holds_changed shows both buttons; Save mine over theirs re-sends on the new version', async ({ page }) => {
  const errors = collectErrors(page);
  const server = await serve(page, { staff: true });
  await openEditor(page);
  await editMode(page);
  const b = await photoBox(page);
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.5);
  await page.mouse.click(b.x + b.width * 0.7, b.y + b.height * 0.5);
  // Someone else saved: the server is on version 4 now. Save mine over theirs reads their set first (S6), then sends on that version.
  server.next = { status: 409, body: { error: 'holds_changed', version: 4 } };
  server.version = 4;
  await page.locator('[data-save]').click();
  const alert = page.getByRole('alert').filter({ hasText: 'Someone else saved holds on this photo after you opened it.' });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole('button', { name: 'Load their holds' })).toBeVisible();
  await expect(alert.getByRole('button', { name: 'Save mine over theirs' })).toBeVisible();
  await alert.getByRole('button', { name: 'Save mine over theirs' }).click();
  await expect(page.locator('[data-save]')).toHaveText('Saved');
  expect(server.puts.map((p) => p.baseVersion)).toEqual([0, 4]);
  expect(server.puts[1]!.holds).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('a 400 crosses on hold 4 says which hold, and keeps the changes', async ({ page }) => {
  const server = await serve(page, { staff: true });
  await openEditor(page);
  await editMode(page);
  const b = await photoBox(page);
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
  server.next = { status: 400, body: { error: 'invalid', index: 3, reason: 'crosses' } };
  await page.locator('[data-save]').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Hold 4 crosses over itself. Move its points apart and save again.' })).toBeVisible();
  await expect(count(page)).toHaveText(/^1 hold/);
  await expect(page.locator('[data-save]')).toHaveText('Save');
});

test('reload with unsaved holds asks to restore them; Restore brings them back', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page, { staff: true });
  await openEditor(page);
  await editMode(page);
  const b = await photoBox(page);
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.4);
  await page.mouse.click(b.x + b.width * 0.7, b.y + b.height * 0.6);
  await expect(count(page)).toHaveText(/^2 holds/);
  await page.reload();
  const ask = page.locator('[data-ask=restore]');
  await expect(ask).toContainText('You have unsaved holds on this phone from earlier. Restore them?');
  await ask.getByRole('button', { name: 'Restore' }).click();
  await expect(count(page)).toHaveText(/^2 holds/);
  expect(errors).toEqual([]);
});

test('climber: no Mark holds, the holds page says staff only, the photo zooms with Zoom in and Fit', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page, { staff: false });
  await page.goto(`/spray/${WALL}`);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.locator('[data-menu-row="holds"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Wall photo', exact: true }).click();
  await expect(page.locator('[data-spray-photo]')).toBeVisible();
  await expect(page.getByText('For staff')).toHaveCount(0);
  const k0 = (await layerScale(page)).k;
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => (await layerScale(page)).k).toBeGreaterThan(k0 * 1.4);
  await page.getByRole('button', { name: 'Fit' }).click();
  await expect.poll(async () => (await layerScale(page)).k).toBeCloseTo(k0, 4);
  await page.goto(`/spray/${WALL}/holds`);
  await expect(page.getByText("Only this gym's staff can mark holds.")).toBeVisible();
  expect(errors).toEqual([]);
});

test('leaving with unsaved holds asks first; Stay keeps them, Leave goes', async ({ page }) => {
  await serve(page, { staff: true });
  await openEditor(page);
  await editMode(page);
  const b = await photoBox(page);
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
  await expect(count(page)).toHaveText(/^1 hold/);
  await page.getByRole('button', { name: 'Back' }).click();
  const ask = page.locator('[data-ask=leave]');
  await expect(ask).toContainText(/changes that aren't saved yet/);
  await ask.getByRole('button', { name: 'Stay' }).click();
  await expect(count(page)).toHaveText(/^1 hold/);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.locator('[data-ask=leave]').getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(new RegExp(`/spray/${WALL}$`));
});

// Opened by a direct load or a refresh (not by the Mark holds link), Back and the tab bar must still ask before leaving with unsaved holds.
test('opened directly (a refresh or a shared link), leaving with unsaved holds still asks first', async ({ page }) => {
  await serve(page, { staff: true });
  await page.goto(`/spray/${WALL}/holds`);
  await expect(page.locator('[data-spray-photo]')).toBeVisible();
  await editMode(page);
  const b = await photoBox(page);
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
  await expect(count(page)).toHaveText(/^1 hold/);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('[data-ask=leave]')).toBeVisible();
  await page.getByRole('button', { name: 'Stay' }).click();
  await expect(page.locator('[data-ask=leave]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Map' }).click();
  await expect(page.locator('[data-ask=leave]')).toBeVisible();
  await expect(page).toHaveURL(/\/holds$/);
});
