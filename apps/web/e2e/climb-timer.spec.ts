import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockFeed } from './crew.fixture';
import { ME, mockProfile } from './profile.fixture';

// K25 rest timer on the climb page, with a fake clock: stopwatch, pause, a simulated screen lock, reload, rest, two climbs.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const T0 = Date.UTC(2026, 11, 10, 18, 0, 0);
// The stopwatch is resumed at T0 + 66 s, so a clock one hour on from there reads 1:00:05.
const LOCKED = T0 + 66_000 + 3_600_000;

const climbPage = (id: string) => ({
  id, gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', gradeNumeric: 4, kind: 'boulder', holdColor: '#f5d90a', holdColor2: null,
  setDate: T0 - 864e5, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 0, recentSenders: [], youSent: false, youProject: false, live: true, rating: null,
});

async function serve(page: Page) {
  await mockFeed(page);
  await mockProfile(page, ME);
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: T0 }));
  await page.route('**/api/climbs/c1', (r) => json(r, climbPage('c1')));
  await page.route('**/api/climbs/c2', (r) => json(r, climbPage('c2')));
}

const wake = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

// A fresh page load may or may not keep the fake clock; put it where this test expects it.
// On a paused clock the page's own timers (data loading) only move when the clock is run, so nudge it until the timer is drawn.
const settle = async (page: Page, at: number) => {
  if (Math.abs((await page.evaluate(() => Date.now())) - at) > 120_000) await page.clock.setSystemTime(at);
  for (let i = 0; i < 20 && !(await page.locator('[data-climb-timer]').count()); i++) {
    await page.clock.runFor(50);
    await page.waitForTimeout(50);
  }
};

test('the rest timer: stopwatch, pause, a screen lock, reload, rest, two climbs, and no server traffic', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  const writes: string[] = [];
  await serve(page);
  await page.clock.install({ time: T0 });
  await page.goto('/climb/c1');
  const timer = page.locator('[data-climb-timer]');
  const clock = timer.getByRole('timer');
  const status = timer.getByRole('status');
  await expect(clock).toHaveText('0:00');
  await page.clock.pauseAt(T0 + 1_000);
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/') && (r.method() !== 'GET' || /\/tries|\/api\/log/.test(u.pathname))) writes.push(`${r.method()} ${u.pathname}`);
  });

  // Stopwatch
  await timer.getByRole('button', { name: 'Start the timer' }).click();
  await page.clock.runFor(5_000);
  await expect(clock).toHaveText('0:05');
  await timer.getByRole('button', { name: 'Pause the timer' }).click();
  await page.clock.runFor(60_000);
  await expect(clock).toHaveText('0:05');
  await expect(status).toHaveText('Paused');
  await timer.getByRole('button', { name: 'Resume the timer' }).click();

  // A screen lock, simulated: the clock jumps and no timers fire
  await page.clock.setSystemTime(LOCKED);
  await wake(page);
  await expect(clock).toHaveText(/^1:00:0\d$/);

  // Reload stands in for the app being killed
  await page.reload();
  await settle(page, LOCKED);
  await expect(clock).toHaveText(/^1:00:\d\d$/);
  await expect(timer.getByRole('button', { name: 'Pause the timer' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('vekt.timer.c1'))).toContain('"v":1');

  // Rest
  await timer.getByRole('button', { name: 'Reset the timer' }).click();
  expect(await page.evaluate(() => localStorage.getItem('vekt.timer.c1'))).toBeNull();
  await timer.getByRole('button', { name: 'Start a 3 minute rest' }).click();
  await expect(clock).toHaveText('3:00');
  await expect(status).toHaveText('Resting');
  await page.clock.runFor(180_000);
  await expect(clock).toHaveText('0:00');
  await expect(status).toHaveText('Rest over');
  await timer.getByRole('button', { name: 'Reset the timer' }).click();

  // Two climbs
  await timer.getByRole('button', { name: 'Start the timer' }).click();
  await page.clock.runFor(7_000);
  await page.goto('/climb/c2');
  await settle(page, LOCKED + 190_000);
  await expect(clock).toHaveText('0:00');
  await expect(timer.getByRole('button', { name: 'Start the timer' })).toBeVisible();
  await timer.getByRole('button', { name: 'Start the timer' }).click();
  await page.clock.runFor(3_000);
  await expect(clock).toHaveText('0:03');
  await page.goto('/climb/c1');
  await settle(page, LOCKED + 190_000);
  await expect(clock).toHaveText(/^0:\d\d$/);
  await expect(timer.getByRole('button', { name: 'Pause the timer' })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('vekt.timer.')).sort())).toEqual(['vekt.timer.c1', 'vekt.timer.c2']);

  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});
