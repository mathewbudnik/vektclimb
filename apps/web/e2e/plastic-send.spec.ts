import { expect, test, type Page } from '@playwright/test';

// Send to Plastic (owner only), through mocked /api/setter routes: nothing reaches a worker or Plastic. A day with three
// planned walls: one with four taken climbs, one with nothing taken, one made in VEKT with no Plastic twin. The owner
// picks how to send, confirms, and sees what to do in Plastic.
const DATE = '2026-12-16';
const ME = { id: 'st-me', email: 'me@vekt.test', name: 'Mathew', role: 'admin', joined: true };
const SHOTS = process.env.PLASTIC_SHOTS;

const climbs = [
  { colour: 'Green', hex: '#22aa44', hex2: null, grade: 'V0', dot: true },
  { colour: 'Pink', hex: '#ff5fa2', hex2: null, grade: 'V11', dot: true },
  { colour: 'Black', hex: '#1b1b1f', hex2: null, grade: 'V4', dot: true },
  { colour: 'Purple', hex: '#8a4fff', hex2: null, grade: 'V8', dot: false },
];
const wall = (over: Record<string, unknown>) => ({ plasticWallName: null, liveWallSetId: null, setName: 'Dec 16 Set', planKey: '4-abc', refused: null, climbs: [], skipped: [], sent: null, ...over });

function serve(page: Page, start: Record<string, unknown> | null = null) {
  const posts: unknown[] = [];
  let sent: Record<string, unknown> | null = start;
  const preview = () => ({
    date: DATE,
    enabled: true,
    runByVekt: true,
    walls: [
      wall({ vektWallId: 'sst-w4494', wallName: 'Hummingbird 8', plasticWallName: 'Zone 8', liveWallSetId: '71810', climbs, sent, skipped: [{ text: 'Orange V2', reason: 'not taken yet (no spot, no setter)' }, { text: 'Teal V3', reason: 'colour Teal has no Plastic colour' }] }),
      wall({ vektWallId: 'sst-w4493', wallName: 'Hummingbird 7', plasticWallName: 'Zone 7', liveWallSetId: '71809', skipped: [{ text: 'Blue V1', reason: 'not taken yet (no spot, no setter)' }] }),
      wall({ vektWallId: 'sst-new', wallName: 'Training board', refused: 'made in VEKT, no Plastic wall' }),
    ],
  });
  const answer = (path: string): unknown => {
    if (path === '/me') return { email: ME.email, gyms: [{ slug: 'sst', name: 'Silver Street', role: 'admin' }] };
    if (path === '/gyms/sst') return { slug: 'sst', name: 'Silver Street', role: 'admin', runByVekt: true, staleWeeks: 6, walls: [], colors: [], staff: [ME] };
    if (path === '/gyms/sst/plastic') return { enabled: true, runByVekt: true };
    if (path === `/gyms/sst/day/${DATE}/plastic`) return preview();
    if (path === '/media/status') return { enabled: false };
    return undefined;
  };
  return Promise.all([
    page.route('**/api/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' })),
    page.route('**/api/setter/**', (r) => {
      const url = new URL(r.request().url());
      const path = url.pathname.replace(/^\/api\/setter/, '');
      if (r.request().method() === 'POST' && path === `/gyms/sst/day/${DATE}/plastic/sst-w4494`) {
        posts.push(r.request().postDataJSON());
        sent = { mode: 'new-set', plasticWallSetId: '80000', climbs: 4, dots: 3, finished: true, stopped: null };
        return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ wall: preview().walls[0], log: [], stopped: null }) });
      }
      const body = r.request().method() === 'GET' ? answer(path) : undefined;
      if (body === undefined) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' });
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    }),
    page.routeWebSocket('**/api/**', (ws) => ws.close()),
  ]).then(() => posts);
}

test('the owner checks what goes to Plastic, picks how, confirms, and is told to publish in Plastic', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && errors.push(m.text()));
  const posts = await serve(page);
  await page.goto(`/setter/sst/plastic/${DATE}`);

  const h8 = page.locator('[data-plastic-wall="sst-w4494"]');
  await expect(h8.getByText('Plastic: Zone 8')).toBeVisible();
  await expect(h8.getByText('place the dot in Plastic')).toBeVisible();
  await expect(page.locator('[data-plastic-wall="sst-w4493"]').getByText('Nothing taken on this wall yet.')).toBeVisible();
  await expect(page.locator('[data-plastic-wall="sst-new"]').getByText('Can’t be sent: made in VEKT, no Plastic wall.')).toBeVisible();
  await expect(h8.locator('[data-row="plastic-mode-new-set"]')).toHaveAttribute('aria-pressed', 'true');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plastic-send-${info.project.name}-1-list.png`, fullPage: true });

  await h8.getByText('2 climbs won’t be sent').click();
  await expect(h8.getByText('Teal V3: colour Teal has no Plastic colour')).toBeVisible();

  await h8.locator('[data-row="plastic-mode-live"]').click();
  await expect(h8.locator('[data-row="plastic-mode-live"]')).toHaveAttribute('aria-pressed', 'true');
  await h8.locator('[data-row="plastic-mode-new-set"]').click();
  await h8.locator('[data-plastic-send]').click();
  await expect(h8.getByText('Make a new set of 4 climbs on Plastic’s Zone 8?')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plastic-send-${info.project.name}-2-confirm.png`, fullPage: true });
  expect(posts).toHaveLength(0);

  await h8.locator('[data-plastic-confirm]').click();
  await expect(h8.getByText('Sent 4 climbs to Plastic as a new set, 3 with a dot. In Plastic, open Zone 8 and press Publish Set.')).toBeVisible();
  await expect(h8.getByRole('link', { name: 'Open Plastic' })).toHaveAttribute('href', 'https://set.plastick.rocks/');
  expect(posts).toEqual([{ mode: 'new-set', planKey: '4-abc' }]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plastic-send-${info.project.name}-3-sent.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test('a send that stopped for good says to check Plastic by hand, with no button to press again', async ({ page }, info) => {
  await serve(page, { mode: 'new-set', plasticWallSetId: '80000', climbs: 0, dots: 0, finished: false, stopped: 'mismatch' });
  await page.goto(`/setter/sst/plastic/${DATE}`);
  const h8 = page.locator('[data-plastic-wall="sst-w4494"]');
  await expect(h8.locator('[data-plastic-sent="mismatch"]')).toContainText('Check that set in Plastic by hand');
  await expect(h8.locator('[data-plastic-send]')).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plastic-send-${info.project.name}-4-stopped.png`, fullPage: true });
});
