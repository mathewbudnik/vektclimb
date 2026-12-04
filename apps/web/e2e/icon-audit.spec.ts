// Every faceted icon must read on the background it sits on, in Light and Dark (owner, 2026-12-04).
// Walks the main screens, finds each icon, works out the colour behind it, and measures how much of the
// icon stands out. An icon fails when nothing in it stands out clearly, or when most of it melts into the
// background. The report is written beside the screenshots.
import { expect, test, type Page } from '@playwright/test';
import type { Inbox } from '@vekt/shared';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CREW, ME_IN_CREW, blendLayers, gym, mockCrew, mockMap } from './crew.fixture';
import { PROGRESS } from './profile.fixture';

const OUT = 'docs/screenshots/icon-audit-2026-12-04';
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const T = Date.now();
const INBOX: Inbox = {
  unread: 0,
  items: [
    { id: 'lost:1', kind: 'wall_taken', at: T - 3.6e6, title: 'Ana took Comp Wall 15', detail: '2 more sends take it back', href: '/?gym=sst', cta: 'Take it back' },
    { id: 'set:1', kind: 'new_set', at: T - 7.2e6, title: 'New set on the Arch', detail: '3 climbs to scout', href: '/?gym=sst' },
    { id: 'league:1', kind: 'league_week', at: T - 9e6, title: 'Week ended: you finished 3rd', detail: 'Promoted to Silver', href: '/stack?gym=sst' },
    { id: 'send:1', kind: 'crew_send', at: T - 1e7, title: 'Sam flashed V4 Purple on the Arch', detail: null },
    { id: 'paid:1', kind: 'bounty_paid', at: T - 2e7, title: 'Bounty paid: +40 XP', detail: null, href: '/?gym=sst' },
    { id: 'up:1', kind: 'bounties_up', at: T - 3e7, title: '4 new bounties this week', detail: null, href: '/?gym=sst' },
  ],
};

export type IconReading = { where: string; icon: string; size: number; behind: string; best: number; lost: number };

/** Runs in the page: one reading per visible faceted icon. */
function readIcons(where: string): IconReading[] {
  const parse = (c: string): [number, number, number, number] | null => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (m) {
      const p = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0]!, p[1]!, p[2]!, p[3] ?? 1];
    }
    // color-mix() and friends compute to `color(srgb r g b / a)` with 0..1 channels.
    const s = /color\(srgb ([^)]+)\)/.exec(c);
    if (!s) return null;
    const q = s[1]!.split(/[ /]+/).filter(Boolean).map(Number);
    return [q[0]! * 255, q[1]! * 255, q[2]! * 255, q[3] ?? 1];
  };
  const lum = ([r, g, b]: number[]) => {
    const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
  };
  const ratio = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const over = (top: number[], under: number[]) => top.slice(0, 3).map((v, i) => v * top[3]! + under[i]! * (1 - top[3]!));
  const probe = document.createElement('span');
  document.body.append(probe);
  const out: IconReading[] = [];
  for (const svg of document.querySelectorAll<SVGSVGElement>('svg.vk-svg')) {
    const box = svg.getBoundingClientRect();
    if (box.width < 4 || box.bottom < 0 || box.top > innerHeight || getComputedStyle(svg).visibility === 'hidden') continue;
    // The colour behind: the nearest ancestors' backgrounds, composited from the page up.
    const stack: number[][] = [];
    for (let el: Element | null = svg.parentElement; el; el = el.parentElement) {
      const cs = getComputedStyle(el);
      // A gradient counts by its first colour when that is a real fill; a faint pattern (lattice lines) is ignored.
      const img = cs.backgroundImage !== 'none' ? parse(cs.backgroundImage) : null;
      if (img && img[3] >= 0.5) stack.push(img);
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0) stack.push(c);
      if ((img && img[3] >= 0.99) || (c && c[3] >= 0.99)) break;
    }
    let behind = [255, 255, 255];
    for (const c of stack.reverse()) behind = over(c, behind);
    const fills = [...svg.querySelectorAll<SVGElement>('polygon, path, rect, circle')]
      .filter((f) => !f.closest('defs, clipPath'))
      .map((f) => {
        probe.style.color = getComputedStyle(f).fill;
        const c = parse(getComputedStyle(probe).color);
        return c && c[3] > 0 ? ratio(over([c[0], c[1], c[2], c[3] * Number(getComputedStyle(f).opacity || 1)], behind), behind) : null;
      })
      .filter((v): v is number => v !== null);
    if (!fills.length) continue;
    const g = svg.querySelector('g[class]')?.getAttribute('class') ?? '?';
    const host = svg.closest('button, a, li, [role="dialog"], [data-plane], p, div');
    out.push({
      where: `${where} / ${(host?.getAttribute('aria-label') ?? host?.textContent ?? '').trim().slice(0, 36)}`,
      icon: g.replace(/^vp-/, ''),
      size: Math.round(box.width),
      behind: `rgb(${behind.map(Math.round).join(',')})`,
      best: Math.round(Math.max(...fills) * 10) / 10,
      lost: Math.round((fills.filter((v) => v < 1.3).length / fills.length) * 100),
    });
  }
  probe.remove();
  return out;
}

/** An icon reads when one facet clearly stands out and no facet melts into the background (under 1.3 to 1). */
export const fails = (r: IconReading) => r.best < 3 || r.lost > 0;

test.describe('icons on their backgrounds', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`every icon reads on what it sits on, ${scheme}`, async ({ page }, info) => {
      test.skip(info.project.name !== 'mobile', 'the icons and their backgrounds are the same on desktop');
      test.setTimeout(90_000);
      mkdirSync(OUT, { recursive: true });
      await page.emulateMedia({ colorScheme: scheme });
      await mockCrew(page, ME_IN_CREW, CREW);
      await mockMap(page, blendLayers());
      await page.route('**/api/me/profile', (r) => r.fulfill(json(PROGRESS)));
      await page.route('**/api/me/inbox?gym=*', (r) => r.fulfill(json(INBOX)));
      await page.route('**/api/gyms/sst/league*', (r) =>
        r.fulfill(json({ gym: 'sst', week: 'this', floor: 3, floors: ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Terranova', 'Alphane'], up: 1, down: 0, endsAt: T + 8.64e7, rows: [], me: { floor: 3, maxFloor: 3, rank: 2 }, lastResult: { fromFloor: 2, toFloor: 3, rank: 2, veks: 340, result: 'up', podiums: [{ place: 1, area: 'Arch', xp: 30 }], held: { pieces: 3, xp: 30 }, bountyXp: 40 } })),
      );
      const all: IconReading[] = [];
      const shot = async (name: string) => {
        await page.waitForTimeout(700);
        all.push(...(await page.evaluate(readIcons, name)));
        await page.screenshot({ path: `${OUT}/${name}-${scheme}.png` });
      };
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Log a climb' })).toBeVisible();
      await shot('map');
      // A piece sheet with one climb marked sent and one flashed.
      await page.goto(`/?gym=sst&wall=${gym.walls.find((w) => w.name === 'Zone 15')!.id}`);
      const sheet = page.getByRole('dialog').first();
      await expect(sheet).toBeVisible();
      const chips = sheet.locator('[data-climbs] button');
      if (await chips.count()) {
        await chips.nth(0).click();
        if ((await chips.count()) > 1) await chips.nth(1).click().then(() => chips.nth(1).click());
      }
      await shot('piece-sheet');
      await page.goto('/inbox');
      await expect(page.locator('[data-inbox-item]').first()).toBeVisible();
      await shot('inbox');
      await page.goto('/stack');
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.waitForTimeout(1200);
      await shot('week-result');
      await page.getByRole('button', { name: 'Continue' }).click().catch(() => {});
      await shot('divisions');
      await page.goto('/crew');
      await shot('crew');
      await page.goto('/profile');
      await shot('you');
      writeFileSync(`${OUT}/readings-${scheme}.json`, JSON.stringify(all, null, 1));
      const bad = all.filter(fails).map((r) => `${r.where} | ${r.icon} ${r.size}px on ${r.behind}: best ${r.best}, lost ${r.lost}%`);
      expect([...new Set(bad)]).toEqual([]);
    });
  }
});
