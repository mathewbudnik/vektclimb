import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LogRequest, LogResponse } from '@vekt/shared';
import { waitForMapReady } from './ready';

// Hold a grade chip on the climber map: a menu opens with Flash, Send and Try; slide onto one and let go to log it.
// A send waits 6 s with Undo showing before it is posted; the clock is faked so the tests do not.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
// The storage goes to the origin the run serves the app from (the config's baseURL), so a run on any port gets it.
const STORAGE = (baseURL: string | undefined, extra: { name: string; value: string }[] = []) => ({
  cookies: [],
  origins: [{ origin: new URL(baseURL!).origin, localStorage: [{ name: 'vekt.gym', value: 'sst' }, { name: 'vekt:mapView', value: 'individual' }, ...extra] }],
});

async function mockApi(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  const posts: LogRequest[] = [];
  const tries: { climbId: string; delta: number }[] = [];
  // Zone names, the way into the chips, are on the game-off map.
  await page.route('**/api/gyms/sst', (r) => json(r, { ...gym, gym: { ...gym.gym, game: false } }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/me?gym=*', (r) =>
    json(r, { id: 'u1', displayName: 'Moss Back', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } }),
  );
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  // The climb page "Add details" opens.
  await page.route('**/api/climbs/*', (r) => {
    const id = r.request().url().split('/').at(-1)!.split('?')[0]!;
    return json(r, {
      id, gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', gradeNumeric: 4, kind: 'boulder', holdColor: '#f5d90a', holdColor2: null,
      setDate: null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 0, recentSenders: [], youSent: false, youProject: false, live: true,
      rating: { canRate: true, canVoteGrade: true, mine: null, stars: null, grade: null },
    });
  });
  await page.route('**/api/climbs/*/tries', (r) => {
    const climbId = r.request().url().split('/').at(-2)!;
    const body = r.request().postDataJSON() as { delta: number };
    tries.push({ climbId, delta: body.delta });
    return json(r, { tries: 1 });
  });
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON() as LogRequest;
    posts.push(req);
    const res: LogResponse = {
      accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at' as const, countsForTerritory: true, xp: 10 })),
      rejected: [],
      tier: { tier: 'BASE', provisional: true },
    };
    return json(r, res);
  });
  return { posts, tries };
}

const centreOf = async (el: Locator) => {
  const b = (await el.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

/** Zoom in on the first zone until the grade chips show, then slide the map so one chip sits mid-screen with room for the menu on both sides. */
async function openChips(page: Page) {
  await page.goto('/');
  await waitForMapReady(page);
  await page.locator('[data-zone-label]').first().click();
  await expect(page.locator('[data-left-climb]').first()).toBeVisible();
  await page.waitForTimeout(900); // the camera settles
  const width = page.viewportSize()!.width;
  const height = page.viewportSize()!.height;
  const roomy = async () => {
    const rects = page.locator('[data-left-climb] rect');
    const n = await rects.count();
    for (let i = 0; i < n; i++) {
      const c = await centreOf(rects.nth(i));
      if (c.x > 190 && c.x < width - 190 && c.y > 170 && c.y < height - 220) return rects.nth(i);
    }
    return null;
  };
  let chip = await roomy();
  if (!chip) {
    // Pan the map under one chip (a drag that starts on a chip is a pan once it moves past 10 px).
    const first = page.locator('[data-left-climb] rect').first();
    const c = await centreOf(first);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    const dx = width / 2 - c.x;
    const dy = height / 2 - 60 - c.y;
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(c.x + (dx * i) / 12, c.y + (dy * i) / 12);
      await page.waitForTimeout(20);
    }
    await page.waitForTimeout(250);
    await page.mouse.up();
    await page.waitForTimeout(900);
    chip = await roomy();
  }
  expect(chip, 'a chip with room for the menu on screen').not.toBeNull();
  const group = chip!.locator('xpath=..');
  return { chip: chip!, id: (await group.getAttribute('data-climb-id'))!, grade: (await group.getAttribute('data-left-climb'))! };
}

/** Press on the chip and keep it down until the menu is up. */
async function hold(page: Page, chip: Locator) {
  const c = await centreOf(chip);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.waitForTimeout(350);
  // The menu's own box has no size (its petals are placed around it), so it is attached; its petals are what show.
  await expect(page.locator('[data-petal-menu]')).toBeAttached();
  await expect(page.locator('[data-petal="send"]')).toBeVisible();
  return c;
}

/** Slide to the middle of a petal's name and wait for it to light. */
async function slideTo(page: Page, action: 'flash' | 'send' | 'try') {
  const at = await centreOf(page.locator(`[data-petal="${action}"] [data-petal-label]`));
  await page.mouse.move(at.x, at.y, { steps: 6 });
  await expect(page.locator(`[data-petal="${action}"][data-petal-hover]`)).toBeVisible();
}

async function sendOn(page: Page) {
  const found = await openChips(page);
  await hold(page, found.chip);
  await slideTo(page, 'send');
  await page.mouse.up();
  return found;
}

test.describe('Hold a climb to log it', () => {
  test.use({ storageState: async ({ baseURL }, use) => use(STORAGE(baseURL)) });

  test('hold, slide to Send, let go: a bar with Undo, and one POST after 6 s', async ({ page }) => {
    await page.clock.install();
    const { posts } = await mockApi(page);
    const { chip, id, grade } = await openChips(page);
    await hold(page, chip);
    await expect(page.locator('[data-petal-menu]')).toHaveAttribute('data-side', 'east');
    await slideTo(page, 'send');
    await page.mouse.up();
    const bar = page.locator('[data-log-bar="send"]');
    await expect(bar).toContainText('Sent');
    await expect(bar).toContainText(grade);
    await expect(bar.locator('[data-log-undo]')).toBeVisible();
    await expect(page.locator('[data-petal-menu]')).toHaveCount(0);
    expect(posts).toHaveLength(0);
    await page.clock.fastForward(6500);
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]!.sends).toHaveLength(1);
    expect(posts[0]!.sends[0]).toMatchObject({ climbId: id, isFlash: false });
    await expect(page.locator(`[data-left-climb][data-climb-id="${id}"]`)).toHaveCount(0);
  });

  test('the petals play on the compositor: plain curves, and nothing blurred again on every frame', async ({ page }) => {
    await mockApi(page);
    const { chip } = await openChips(page);
    // Everything that moves while the menu opens and a petal lights. A linear() curve (a motion `type: 'spring'`) is played
    // by the page itself on iPhones before iOS 27.3, and a blur inside a petal was redrawn as it grew (60 ms a frame).
    await page.evaluate(() => {
      const w = window as unknown as { seen: Set<string>; blurred: number };
      w.seen = new Set();
      w.blurred = 0;
      const look = () => {
        for (const a of document.getAnimations()) {
          const el = (a.effect as KeyframeEffect).target;
          if (el?.closest('[data-petal-menu]')) w.seen.add(String(a.effect!.getTiming().easing).replace(/\(.*/, '()'));
        }
        for (const el of document.querySelectorAll('[data-petal] *')) if (getComputedStyle(el).filter.includes('blur')) w.blurred++;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await hold(page, chip);
    await slideTo(page, 'send');
    const { seen, blurred } = await page.evaluate(() => {
      const w = window as unknown as { seen: Set<string>; blurred: number };
      return { seen: [...w.seen], blurred: w.blurred };
    });
    expect(seen).toContain('cubic-bezier()');
    expect(seen).not.toContain('linear()');
    expect(blurred).toBe(0);
    await page.mouse.move(5, 5);
    await page.mouse.up();
  });

  test('Undo inside the window posts nothing and the chip comes back', async ({ page }) => {
    await page.clock.install();
    const { posts } = await mockApi(page);
    const { id } = await sendOn(page);
    await expect(page.locator(`[data-left-climb][data-climb-id="${id}"]`)).toHaveCount(0);
    await page.locator('[data-log-undo]').click();
    await expect(page.locator('[data-log-bar]')).toHaveCount(0);
    await page.clock.fastForward(7000);
    expect(posts).toHaveLength(0);
    await expect(page.locator(`[data-left-climb][data-climb-id="${id}"]`)).toHaveCount(1);
  });

  test('a quick tap opens the climb as before, with no menu', async ({ page }) => {
    await mockApi(page);
    const { chip } = await openChips(page);
    const c = await centreOf(chip);
    await page.mouse.click(c.x, c.y);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('[data-petal-menu]')).toHaveCount(0);
  });

  test('a 300 ms press on a chip opens the climb too: the menu shows, then closes as a cancel', async ({ page }) => {
    await page.clock.install();
    const { posts } = await mockApi(page);
    const { chip } = await openChips(page);
    const c = await centreOf(chip);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.clock.fastForward(300);
    await expect(page.locator('[data-petal-menu]')).toBeAttached();
    await page.mouse.up();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('[data-petal-menu]')).toHaveCount(0);
    await expect(page.locator('[data-log-bar]')).toHaveCount(0);
    await page.clock.fastForward(7000);
    expect(posts).toHaveLength(0);
  });

  test('Add details posts the send at once and opens the climb page', async ({ page }) => {
    await page.clock.install();
    const { posts } = await mockApi(page);
    const { id } = await sendOn(page);
    await expect(page.locator('[data-log-bar="send"]')).toBeVisible();
    expect(posts).toHaveLength(0);
    await page.locator('[data-log-details]').click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]!.sends[0]).toMatchObject({ climbId: id });
    await expect(page).toHaveURL((u) => u.pathname === `/climb/${id}` && u.hash === '#rate');
    await expect(page.locator('#rate')).toBeInViewport();
    // Scrolled to, not merely on a long page: the panel's top is in the upper part of the screen.
    const top = await page.locator('#rate').evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeLessThan(page.viewportSize()!.height * 0.4);
  });

  test('release on Try: "Try 1" and a POST to the climb’s tries', async ({ page }) => {
    const { tries } = await mockApi(page);
    const { chip, id } = await openChips(page);
    await hold(page, chip);
    await slideTo(page, 'try');
    await page.mouse.up();
    await expect(page.locator('[data-log-bar="try"]')).toContainText('Try 1');
    await expect.poll(() => tries.length).toBe(1);
    expect(tries[0]).toMatchObject({ climbId: id, delta: 1 });
  });

  test.describe('left-handed', () => {
    test.use({ storageState: async ({ baseURL }, use) => use(STORAGE(baseURL, [{ name: 'vekt.petalSide', value: 'left' }])) });
    test('the menu opens to the west', async ({ page }) => {
      await mockApi(page);
      const { chip } = await openChips(page);
      await hold(page, chip);
      await expect(page.locator('[data-petal-menu]')).toHaveAttribute('data-side', 'west');
      await page.mouse.up();
    });
  });
});
