import { expect, test, type Page } from '@playwright/test';
import { STYLE_SPECS } from '../src/profile/helix/model';
import { ME, ZERO_PROFILE, mockProfile } from './profile.fixture';

// The helix on phones (< 1024 px): a light SVG drawing, mix first, thumb-sized controls, and 3D only on request.
const root = (page: Page) => page.locator('[data-mastery-helix]');

const openYou = async (page: Page) => {
  await page.goto('/profile');
  await expect(root(page)).toBeVisible();
};

/** A point inside the helix drawing that no button covers (the signature callouts float over it). */
const freeHelixPoint = async (page: Page) => {
  const pt = await page.locator('[data-helix-canvas]').evaluate((canvas) => {
    const box = canvas.getBoundingClientRect();
    const fx = [0.5, 0.42, 0.58, 0.35, 0.65, 0.5, 0.45, 0.55];
    const fy = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3];
    for (const x of fx) {
      for (const y of fy) {
        const px = box.left + box.width * x;
        const py = box.top + box.height * y;
        const hit = document.elementFromPoint(px, py);
        if (hit && canvas.contains(hit) && hit.closest('button') == null) return { x: px, y: py };
      }
    }
    return null;
  });
  expect(pt, 'a free point over the helix drawing').not.toBeNull();
  return pt!;
};

const expectThumbSized = async (page: Page, selector: string) => {
  const items = page.locator(selector);
  const count = await items.count();
  let checked = 0;
  for (let i = 0; i < count; i++) {
    const el = items.nth(i);
    if (!(await el.isVisible())) continue;
    const box = await el.boundingBox();
    if (!box) continue;
    const label = (await el.evaluate((node) => node.outerHTML.slice(0, 80))) ?? selector;
    // 0.01 px of slack: elements placed by sub-pixel transforms report heights like 43.99997.
    expect(box.height, `${label} height`).toBeGreaterThanOrEqual(44 - 0.01);
    checked += 1;
  }
  return checked;
};

test.describe('Mastery Helix on phones', () => {
  test('phone You never downloads three.js', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile');
    const scripts: Promise<string>[] = [];
    page.on('response', (res) => {
      if (res.url().endsWith('.js')) scripts.push(res.text().catch(() => ''));
    });
    await mockProfile(page, ME);
    await openYou(page);
    await page.waitForTimeout(1500);
    await expect(page.locator('[data-helix-renderer="flat"]')).toBeVisible();
    expect((await Promise.all(scripts)).some((body) => body.includes('WebGLRenderer'))).toBe(false);

    await page.locator('[data-helix-inspect]').click();
    await expect(root(page)).toHaveAttribute('data-depth', 'inspect');
    const toggle = page.locator('[data-helix-3d]');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-helix-renderer="3d"]')).toBeVisible();
    await expect.poll(async () => (await Promise.all(scripts)).some((body) => body.includes('WebGLRenderer'))).toBe(true);

    await page.locator('[data-helix-back]').click();
    await expect(root(page)).toHaveAttribute('data-depth', 'orbit');
    await expect(page.locator('[data-helix-renderer="flat"]')).toBeVisible();
    await expect(page.locator('[data-helix-renderer="3d"]')).toHaveCount(0);
  });

  test('helix controls are thumb sized', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile');
    await mockProfile(page, ME);
    await openYou(page);
    await page.waitForTimeout(800);
    expect(await expectThumbSized(page, '[data-pillar-pill], [data-helix-inspect], [data-signature-callout]')).toBeGreaterThan(3);

    await page.locator('[data-pillar-pill="terrain"]').click();
    await expect(root(page)).toHaveAttribute('data-depth', 'inspect');
    await page.waitForTimeout(800);
    expect(await expectThumbSized(page, '[data-inspect-pillar], [data-helix-back], [data-helix-3d], [data-rung-scrub]')).toBeGreaterThan(5);
    expect(await expectThumbSized(page, '[data-target^="node:"]')).toBeGreaterThan(0);
  });

  test('inspect grade ticks line up with the drawing', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile');
    await mockProfile(page, ME);
    await openYou(page);
    await page.locator('[data-pillar-pill="terrain"]').click();
    await expect(root(page)).toHaveAttribute('data-depth', 'inspect');
    await page.waitForTimeout(1000);

    const rungOf = new Map(STYLE_SPECS.map((s) => [s.id, s.rung]));
    const chips = page.locator('[data-target^="node:"]');
    let compared = 0;
    for (let i = 0; i < (await chips.count()); i++) {
      const chip = chips.nth(i);
      if (!(await chip.isVisible())) continue;
      const id = (await chip.getAttribute('data-target'))!.slice('node:'.length);
      const tick = page.locator(`[data-rung-scrub="${rungOf.get(id)}"]`);
      if (!(await tick.isVisible())) continue;
      const a = (await chip.boundingBox())!;
      const b = (await tick.boundingBox())!;
      expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)), `${id} chip vs its grade tick`).toBeLessThanOrEqual(12);
      compared += 1;
    }
    expect(compared).toBeGreaterThan(0);
    await page.screenshot({ path: testInfo.outputPath('phone-inspect-terrain.png') });
  });

  test('day one reads in full', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile');
    await mockProfile(page, ME, ZERO_PROFILE);
    await openYou(page);
    const hint = page.locator('[data-day-one-hint]');
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText('Send a climb, then scout its style to light your first one.');
    const fits = await hint.evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(fits).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await expect(page.locator('[data-helix-archetype]')).toHaveText('Uncharted');
    await page.screenshot({ path: testInfo.outputPath('phone-day-one.png') });
  });

  test('day one: every way into Inspect opens on V0 with styles on screen', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile');
    await mockProfile(page, ME, ZERO_PROFILE);
    await openYou(page);
    await expect(page.locator('[data-day-one-cta]')).toBeVisible();
    const visible = () => page.locator('[data-target^="node:"]').evaluateAll((els) => els.filter((e) => (e as HTMLElement).style.visibility === 'visible').length);
    const title = page.locator('[data-helix-inspect-title]');
    for (const entry of ['[data-helix-inspect]', ...['terrain', 'holds', 'movement'].map((p) => `[data-pillar-pill="${p}"]`)]) {
      await page.locator(entry).click();
      await expect(title).toContainText('V0');
      await expect.poll(visible).toBeGreaterThan(2);
      for (const p of ['terrain', 'holds', 'movement', 'all']) {
        await page.locator(`[data-inspect-pillar="${p}"]`).click();
        await page.waitForTimeout(900);
        await expect(title).toContainText('V0');
        expect(await visible(), `${entry} then ${p}`).toBeGreaterThan(2);
      }
      await page.locator('[data-helix-back]').click();
    }
    // 3D: ticks line up with their styles there too.
    await page.locator('[data-helix-inspect]').click();
    await page.locator('[data-helix-3d]').click();
    await expect(page.locator('[data-helix-renderer="3d"] canvas')).toBeVisible();
    await page.waitForTimeout(2500);
    expect(await visible()).toBeGreaterThan(2);
    const jug = (await page.locator('[data-target="node:holds-jug"], [data-target="node:terrain-slab"], [data-target="node:movement-smearing"]').evaluateAll((els) =>
      els.filter((e) => (e as HTMLElement).style.visibility === 'visible').map((e) => e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2),
    ));
    const tick = (await page.locator('[data-rung-scrub="0"]').boundingBox())!;
    expect(Math.min(...jug.map((y) => Math.abs(y - (tick.y + tick.height / 2))))).toBeLessThanOrEqual(12);
  });

  test('a drag that starts on a label moves the helix and does not open the style', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile');
    await mockProfile(page, ME, ZERO_PROFILE);
    await openYou(page);
    await page.locator('[data-pillar-pill="holds"]').click();
    await page.waitForTimeout(1200);
    const jug = page.locator('[data-target="node:holds-jug"]');
    const before = (await jug.boundingBox())!;
    await page.mouse.move(before.x + 40, before.y + 22);
    await page.mouse.down();
    await page.mouse.move(before.x + 40, before.y - 60, { steps: 6 });
    await page.mouse.move(before.x + 40, before.y + 62, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    await expect(root(page)).toHaveAttribute('data-depth', 'inspect');
    await page.mouse.move(before.x + 40, before.y + 22);
    await page.mouse.down();
    await page.mouse.move(before.x + 80, before.y + 22, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    await expect(root(page)).toHaveAttribute('data-depth', 'inspect');
    expect(Math.abs((await jug.boundingBox())!.x - before.x)).toBeGreaterThan(10);
    // A plain tap still opens the style.
    await page.locator('[data-next-style]').click();
    await expect(page.locator('[data-node-name]')).toHaveText('Jug');
  });

  test('a vertical swipe over the orbit helix stays in orbit', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile');
    await mockProfile(page, ME);
    await openYou(page);
    await page.waitForTimeout(600);
    const box = (await page.locator('[data-helix-canvas]').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 200, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    await expect(root(page)).toHaveAttribute('data-depth', 'orbit');

    // The swipe ended outside the helix; the next tap must still count.
    const pt = await freeHelixPoint(page);
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    await page.mouse.up();
    await expect(root(page)).toHaveAttribute('data-depth', 'inspect');
  });

  for (const [who, profile] of [
    ['signed in', undefined],
    ['day one', ZERO_PROFILE],
  ] as const) {
    test(`phone helix block is compact, mix first (${who})`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile');
      await mockProfile(page, ME, profile);
      await openYou(page);
      const check = async () => {
        const stage = (await page.locator('[data-helix-stage]').boundingBox())!;
        const mix = (await page.locator('[data-helix-mix]').boundingBox())!;
        const pill = (await page.locator('[data-pillar-pill]').first().boundingBox())!;
        expect(stage.height).toBeLessThanOrEqual(340);
        expect(pill.y).toBeLessThan(stage.y);
        // The whole block, from the top of the mix row to the bottom of the stage, stays within 420 px.
        // Was 360: the helix grew 60 px (2026-12-02) so all ten grades fit without squashing.
        expect(stage.y + stage.height - Math.min(mix.y, pill.y)).toBeLessThanOrEqual(420);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      };
      await check();
      await page.setViewportSize({ width: 375, height: 667 });
      await page.waitForTimeout(300);
      await check();
    });
  }

  test('wide screens draw the 3D helix', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop');
    await mockProfile(page, ME);
    await openYou(page);
    await expect(page.locator('[data-helix-renderer="3d"]')).toBeVisible();
  });

  test.describe(() => {
    // Opening You is a whole-screen swap, so a run next to other load can still spike past 50 ms; retries
    // absorb that. The known causes are fixed (2026-12-04): the 3D chunk no longer loads on phones, dates
    // share one formatter, and the tab mounts over three frames.
    test.describe.configure({ retries: 2 });

    for (const [who, me, profile] of [
      ['signed in', ME, undefined],
      ['signed out', null, undefined],
      ['day one', ME, ZERO_PROFILE],
    ] as const) {
      test(`@perf no long task over 50 ms when You opens on a phone (${who})`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'perf-mobile', 'perf-mobile only; the root config also lists perf-desktop (3D path)');
        await mockProfile(page, me, profile);
        await page.goto('/settings');
        await page.waitForTimeout(2500);
        await page.evaluate(() => {
          const w = window as unknown as { __longTasks: number[] };
          w.__longTasks = [];
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) w.__longTasks.push(e.duration);
          }).observe({ type: 'longtask' });
        });
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await page.locator('nav[aria-label="Main"] a[href="/profile"]').click();
        await expect(root(page)).toBeVisible();
        await page.waitForTimeout(4000);
        const tasks = await page.evaluate(() => (window as unknown as { __longTasks: number[] }).__longTasks);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        expect(Math.max(0, ...tasks), `long tasks: ${tasks.map((t) => Math.round(t)).join(', ')}`).toBeLessThanOrEqual(50);
      });
    }
  });
});
