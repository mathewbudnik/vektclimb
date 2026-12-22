import { expect, test, type Page } from '@playwright/test';
import { board } from './fixtures/league';
import { CREW, ME, ME_IN_CREW, gymEvents, layer, mockCrew, mockMap } from './crew.fixture';
import { ME as PROFILE_ME, ZERO_PROFILE, mockGameOn, mockProfile } from './profile.fixture';

const TABS = ['Map', 'Gym', 'Feed', 'You'] as const;
/** Each tab's app-bar title (Strava: the screen's name, the map's is the gym). */
const TITLE: Record<(typeof TABS)[number], string> = { Map: 'Silver Street', Gym: 'Silver Street', Feed: 'Feed', You: 'You' };

// The shell doesn't need gym data; keep MAP's fetch off the (absent) API server.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
});

test('tab bar has exactly 4 tabs with the exact labels', async ({ page }) => {
  await page.goto('/');
  const tabs = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  await expect(tabs).toHaveCount(4);
  await expect(tabs).toHaveText([...TABS]);
});

test('navigation moves between tabs and every tab keeps the dark page', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE.Map);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 18, 20)');

  const expected: Record<(typeof TABS)[number], { path: string }> = {
    Gym: { path: '/gym/sst' },
    Feed: { path: '/feed' },
    You: { path: '/profile' },
    Map: { path: '/' },
  };
  for (const label of ['Gym', 'Feed', 'You', 'Map'] as const) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${expected[label].path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE[label]);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 18, 20)');
    await expect(nav.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
  }
});

test('deep links render the right tab', async ({ page }) => {
  await page.goto('/stack');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Divisions');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 18, 20)');
});

test('shell has no drafting chrome, and everything is set in Bricolage Grotesque', async ({ page }) => {
  const fontRequests: string[] = [];
  page.on('request', (r) => {
    if (/archivo|plex|fonts\.(googleapis|gstatic)\.com/i.test(r.url())) fontRequests.push(r.url());
  });
  for (const path of ['/', '/stack', '/feed', '/profile']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // The tab bar comes in its own chunk, a moment after the page.
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    const shell = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Main"]')!;
      const filled = [...nav.querySelectorAll('*')]
        .filter((el) => {
          const bg = getComputedStyle(el).backgroundColor;
          // Decoration hidden from readers doesn't count; Log is a plain tab like the rest.
          // On a phone the bar is a glass capsule and the current tab sits in its lighter inner pill (halftone round 2).
          const glass = innerWidth < 1024 && (el === nav || el.matches('[aria-current="page"]'));
          return bg !== 'rgba(0, 0, 0, 0)' && !glass && !el.closest('[aria-hidden="true"]') && !el.closest('[data-log-anywhere]');
        })
        .map((el) => el.tagName);
      return {
        crosshairs: document.querySelectorAll('svg[viewBox="0 0 17 17"]').length,
        slashes: document.body.innerText.includes('//'),
        filled,
        badFonts: [...document.querySelectorAll('*')]
          .map((el) => getComputedStyle(el).fontFamily)
          .filter((f) => /archivo|plex|\binter\b/i.test(f)).length,
      };
    });
    expect(shell.crosshairs, `crosshairs on ${path}`).toBe(0);
    expect(shell.slashes, `// in the text on ${path}`).toBe(false);
    expect(shell.filled, `filled tab on ${path}`).toEqual([]);
    expect(shell.badFonts, `Archivo, Plex or Inter on ${path}`).toBe(0);
  }
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The bundled face (native/fonts.ts). A face loads only once text on the page is set in it, so loaded means used.
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')));
  expect(loaded).toContain('Bricolage Grotesque Variable');
  // And the title is drawn with it, not a system fallback (Chromium names the font it rendered each glyph run with).
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'h1, h1 *' });
  const used = new Set<string>();
  for (const nodeId of nodeIds) for (const f of (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts) used.add(`${f.isCustomFont ? 'web' : 'system'}: ${f.familyName}`);
  // The variable file names its instances, e.g. "Bricolage Grotesque 96pt ExtraBold".
  expect([...used]).toEqual([expect.stringMatching(/^web: Bricolage Grotesque\b/)]);
  expect(loaded.filter((f) => /archivo|plex/i.test(f))).toEqual([]);
  expect(fontRequests).toEqual([]);
});

/** The drafting tells, read off the rendered page: slashes, a second family, meters, crop marks. */
async function tells(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => ({
    slashes:
      document.body.innerText.includes('//') ||
      document.title.includes('//') ||
      [...document.querySelectorAll('[aria-label], [placeholder], [title], [alt], svg title')].some((el) =>
        ['aria-label', 'placeholder', 'title', 'alt'].some((a) => el.getAttribute(a)?.includes('//')) || (el.tagName === 'title' && el.textContent?.includes('//')),
      ),
    fonts: [...new Set([...document.body.querySelectorAll('*')].map((el) => getComputedStyle(el).fontFamily))].filter((f) => /archivo|plex|mono/i.test(f)),
    meters: document.querySelectorAll('[role=progressbar], progress, meter').length,
    crosshairs: document.querySelectorAll('svg[viewBox="0 0 17 17"]').length,
  }));
}

test('no drafting tells on any screen', async ({ page }) => {
  const layers = [layer('Arch', 'Bo'), layer('Zone 4', 'Mat'), layer('Portside', 'Mat', { contested: true })];
  const crews = { crews: [{ id: 'c1', name: 'Low Tide', points: 7, walls: 4 }, { id: 'c2', name: 'Chalk Ghosts', points: 3, walls: 2 }] };
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const mapStack = async () => {
    await mockMap(page, layers);
    await page.route('**/api/gyms/sst/crews', (r) => r.fulfill(json(crews)));
  };
  const states: [string, string, () => Promise<void>, string, (() => Promise<void>)?][] = [
    ['map', '/', async () => { await mockCrew(page, ME); await mapStack(); }, '[data-layer="base"] [data-wall-id]'],
    ['stack', '/stack', async () => {
      await mockCrew(page, ME);
      await mapStack();
      await page.route('**/api/gyms/sst/league?*', (r) => r.fulfill(json(board())));
    }, '[data-board]'],
    ['feed, crew, none', '/feed?view=crew', async () => { await mockCrew(page, ME); }, '[data-crew-form]'],
    ['feed, crew', '/feed?view=crew', async () => { await mockCrew(page, ME_IN_CREW, CREW); }, '[data-feed-end]'],
    ['feed, error', '/feed', async () => { await mockCrew(page, 503); }, 'text=Could not load the feed.'],
    ['settings, crew', '/settings', async () => { await mockCrew(page, ME_IN_CREW, CREW); }, '[data-roster]'],
    ['profile', '/profile', async () => { await mockProfile(page, PROFILE_ME); await mockGameOn(page); }, '[data-level]'],
    ['profile, zero', '/profile', async () => { await mockProfile(page, PROFILE_ME, ZERO_PROFILE); await mockGameOn(page); }, '[data-level]'],
    ['profile, error', '/profile', async () => { await mockProfile(page, 500); }, '[data-retry]'],
    ['tv', '/tv/sst', async () => { await mapStack(); }, '[data-testid=tv-title]'],
    ['onboarding how-to', '/onboarding', async () => { await mockCrew(page, ME); }, 'role=heading[name="Log your sends"]'],
    ['onboarding', '/onboarding', async () => {
      await page.route('**/api/auth/providers', (r) => r.fulfill(json({ google: true, magicLink: false, preview: true })));
      await mockCrew(page, null);
    }, 'form[aria-label="Preview sign-in"]'],
    ['replay', '/', async () => {
      await mockCrew(page, ME);
      await mapStack();
      await page.addInitScript(() => localStorage.setItem('vekt.lastVisit', String(Date.now() - 6 * 3_600_000)));
      await page.route('**/api/replay**', (r) => r.fulfill(json({ events: gymEvents().reverse() })));
    }, '[data-replay]'],
    ['tv, signal lost', '/tv/sst', async () => {
      await page.clock.install();
      await mapStack();
      await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ status: 503, body: 'no' }));
      await page.routeWebSocket('**/api/gyms/sst/live', () => {});
    }, '[data-testid=tv-title]', async () => {
      await page.clock.runFor(130_000);
      await expect(page.getByRole('status')).toContainText('Signal lost');
    }],
  ];
  for (const [name, path, setup, ready, after] of states) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/api/**', (r) => r.abort());
    await setup();
    await page.goto(path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await after?.();
    await expect(page.locator(ready).first(), `${name} is drawn`).toBeVisible();
    expect(await tells(page), name).toEqual({ slashes: false, fonts: [], meters: 0, crosshairs: 0 });
  }
});
