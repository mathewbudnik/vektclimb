# Phone Layout Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the five phone/desktop layout defects D1–D5 found by the 2026-11-28 audit.

**Architecture:** Each fix is a Tailwind class change in one component, pinned by a Playwright assertion added to the e2e spec that already mocks that screen. No new components.

**Tech Stack:** React 19, Tailwind v4, Playwright (`apps/web/e2e`).

**Spec:** `docs/superpowers/specs/2026-11-28-phone-layout-pass.md`

## Global Constraints

- Do not edit `apps/web/src/stack/`, `apps/web/src/screens/Stack.tsx`, `apps/web/src/profile/helix/`, `apps/web/src/router.tsx`, `apps/web/vite.config.ts`, `apps/web/src/design/TabBar.tsx` (other sessions own them).
- Touch targets ≥ 44 px (`min-h-11`), per DESIGN.md.
- Every new test sets its own viewport with `page.setViewportSize(...)` (the config runs each test at 390 and 1920).
- Run e2e on an isolated config: copy `playwright.config.ts` to a scratch file with a free port (e.g. 4391) in `baseURL`, `storageState` origin, and the webServer command, `reuseExistingServer: false`, and drop the second (5173 dev) webServer unless running `mastery-helix.spec.ts`. Never use the shared 4173/5173 servers.
- Commit only on branch `claude/layout-pass-75a7d1`. Never `git stash`. Never push.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- A crew with a long name and 8 members at 320: D1's fix must hold with real content, not just the empty crew → the D1 test uses the `CREW` fixture (4 members, 4 feed items).
- Desktop must not change for D1/D4: `lg:grid-cols-12` must still apply; the tall-screen badge stays 144 px → D4 test also asserts the badge is 144 px at 390×844.
- The switch's bigger hit area must not swallow taps on the row text or a neighbour → D3 test taps 6 px above the switch and expects the switch to get it, nothing more.
- Inbox on phones must be unchanged (edge-to-edge rows) → D5 test asserts full width at 390.

---

### Task 1: Crew fits a 320 px phone (D1)

**Files:**
- Modify: `apps/web/src/screens/Crew.tsx:383` (the in-crew screen's outer `grid`)
- Test: `apps/web/e2e/crew.spec.ts`

- [ ] **Step 1: Write the failing test** in `crew.spec.ts`:

```ts
test('in a crew at 320 px: nothing runs off the right edge', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockCrew(page, ME_IN_CREW, CREW);
  await page.goto('/crew');
  const leave = page.getByRole('button', { name: 'Leave', exact: true });
  await expect(leave).toBeVisible();
  expect((await leave.boundingBox())!.x + (await leave.boundingBox())!.width).toBeLessThanOrEqual(320);
  const header = page.locator('[data-crew-header]');
  expect((await header.boundingBox())!.x + (await header.boundingBox())!.width).toBeLessThanOrEqual(320);
  // The sub-tabs scroll inside their own row instead of widening the page.
  const nav = page.getByRole('navigation', { name: 'Crew views' });
  expect((await nav.boundingBox())!.x + (await nav.boundingBox())!.width).toBeLessThanOrEqual(320);
});
```

- [ ] **Step 2: Run it, expect FAIL** (Leave's right edge > 320).
- [ ] **Step 3: Add `grid-cols-1` to the grid at `Crew.tsx:383`** (`grid grid-cols-1 gap-6 … lg:grid-cols-12 …`). Tailwind v4's `grid-cols-1` is `repeat(1, minmax(0, 1fr))`.
- [ ] **Step 4: Run `crew.spec.ts`, expect all PASS.**
- [ ] **Step 5: Commit** `fix(crew): the crew screen fits a 320 px phone`.

### Task 2: Tier pills are 44 px touch targets (D2)

**Files:**
- Modify: `apps/web/src/map/TierSelector.tsx:51` (`h-9` → `min-h-11`)
- Test: `apps/web/e2e/map.spec.ts`

- [ ] **Step 1: Write the failing test** in `map.spec.ts` (use the file's existing gym mock, `serveGym`, as its other Individual-view tests do):

```ts
test('the tier pills are at least 44 px tall, like the view switch above them', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveGym(page);
  await page.goto('/?view=individual');
  for (const radio of await page.getByRole('radiogroup', { name: 'Tier' }).getByRole('radio').all())
    expect((await radio.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
```

- [ ] **Step 2: Run, expect FAIL** (36).
- [ ] **Step 3: Change `h-9` to `min-h-11`** in the pill class list.
- [ ] **Step 4: Run `map.spec.ts`, expect all PASS** (tests that read the map's top strip positions may shift by 8 px; fix only an assertion that hard-codes the old pill height, and say so in the report).
- [ ] **Step 5: Commit** `fix(map): tier pills are 44 px touch targets`.

### Task 3: Switches have a 44 px hit area (D3)

**Files:**
- Modify: `apps/web/src/screens/Settings.tsx:127`, `apps/web/src/push/NotificationSettings.tsx:38`
- Test: `apps/web/e2e/privacy.spec.ts`

- [ ] **Step 1: Write the failing test** in `privacy.spec.ts`:

```ts
test('the switch takes a tap 6 px above its drawn edge (44 px hit area)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const posts = await mockApi(page);
  await page.goto('/settings');
  const toggle = page.getByRole('switch', { name: 'Show my name to everyone' });
  const b = (await toggle.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y - 6);
  await expect(toggle).not.toBeChecked();
  expect(posts).toEqual([{ showName: false }]);
});
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Add `after:absolute after:-inset-x-1 after:-inset-y-2 after:content-['']` to both switch buttons** (both already `relative`; 28 + 2×8 = 44). Leave the knob `<span>` as is.
- [ ] **Step 4: Run `privacy.spec.ts settings.spec.ts notifications.spec.ts`, expect all PASS.**
- [ ] **Step 5: Commit** `fix(settings): switches get a 44 px hit area`.

### Task 4: The scout step fits above Continue on a 375×667 phone (D4)

**Files:**
- Modify: `apps/web/src/log/TickMoment.tsx:231` (column gap) and `:238` (badge size)
- Test: `apps/web/e2e/log.spec.ts`, inside `test.describe('scout and lock')`

- [ ] **Step 1: Write the failing test**, reusing that describe's setup (`mockApi`, `net.scout = () => scoutState({ scouts: 1 })`, `tapTwo`, `LOG 2`):

```ts
test('on a 375×667 phone the scout grade row sits above Continue; a tall phone keeps the big badge', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  // …same setup as the 'a counting send offers the scout step' test, up to the scout step being visible…
  const harder = moment(page).locator('[data-scout-step]').getByRole('button', { name: 'Harder' });
  const cont = moment(page).getByRole('button', { name: 'Continue' });
  const h = (await harder.boundingBox())!;
  expect(h.y + h.height).toBeLessThanOrEqual((await cont.boundingBox())!.y);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await moment(page).locator('[data-tick-badge]').boundingBox())!.height).toBe(144);
});
```

- [ ] **Step 2: Run, expect FAIL** on the first assertion.
- [ ] **Step 3: Implement.** Badge: `size-36 [@media(max-height:700px)]:size-24`. Column: `gap-6 [@media(max-height:700px)]:gap-4`. If the assertion still fails, also drop the headline block's gap and the tiles' height under the same query; stop there and report if it still can't fit.
- [ ] **Step 4: Run `log.spec.ts`, expect all PASS.**
- [ ] **Step 5: Commit** `fix(tick): the scout step fits above Continue on short phones`.

### Task 5: Inbox column is capped on desktop (D5)

**Files:**
- Modify: `apps/web/src/screens/Inbox.tsx:103` (the `<ul data-inbox-list>`)
- Test: `apps/web/e2e/inbox.spec.ts`

- [ ] **Step 1: Write the failing test** in `inbox.spec.ts`:

```ts
test('the list is a 720 px column on desktop and edge to edge on a phone', async ({ page }) => {
  await mockInbox(page, ME, FULL);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/inbox');
  expect((await page.locator('[data-inbox-list]').boundingBox())!.width).toBeLessThanOrEqual(720);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await page.locator('[data-inbox-list]').boundingBox())!.width).toBe(390);
});
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Add `lg:mx-8 lg:mt-6 lg:max-w-[720px]`** to the list's classes.
- [ ] **Step 4: Run `inbox.spec.ts`, expect all PASS.**
- [ ] **Step 5: Commit** `fix(inbox): cap the list at 720 px on desktop`.

### Task 6 (controller, not a subagent): verify

- [ ] `npm test` and `npm run typecheck` pass.
- [ ] Full e2e on the isolated config passes (failures only in specs hard-coding 4173/5173 are known port artifacts; list them).
- [ ] Rebuild, re-run the audit script against the local worker, compare before/after, and send before/after screenshots at 390 and desktop for each fixed screen.
