// Review of claude/glass-w2-shell2 (wave 2, the map-first shell): each task item clicked through as a climber would, switch
// on (and off where the climber side is involved), with the probes the build's own capture did not make: the dock after a
// gym switch with the log bar up, how fast the HUD comes back (so the 1.5 s backstop cannot hide a camera that never
// settles), the queue pill states it never drew (another player's sends, finish profile), the date picker after a pick,
// /?log=true and the switch-off paths. Prints ok / FAIL per check; JPEGs (390x844 at DPR 2) go to OUT.
//   VEKT_VITE_CACHE=... API_PROXY=http://localhost:9 npx vite --port 5408 --strictPort apps/web   (then)
//   node docs/prototypes/glass-2026-12-14/scripts/w2-shell2-review.mjs [part ...]
import fs from 'node:fs';

const M = await import('./w2-shell2-mock.mjs');
const BASE = `http://localhost:${process.env.PORT ?? 5408}`;
const OUT = process.env.OUT ?? `${M.ROOT}/docs/prototypes/glass-2026-12-14/w2-shell2/review`;
fs.mkdirSync(OUT, { recursive: true });
const only = new Set(process.argv.slice(2));
const want = (name) => only.size === 0 || only.has(name);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
};
const b = await M.launch();

async function jpeg(page, name) {
  const file = `${OUT}/${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 72 });
  console.log(`     still ${name}.jpg ${Math.round(fs.statSync(file).size / 1024)} KB`);
}
const strength = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    let o = 1;
    for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return Math.round(o * 100) / 100;
  }, sel);
const hud = async (page) => ({
  dock: await strength(page, '[data-dock-bar]'),
  gym: await strength(page, '[data-control="gym"]'),
  calm: await page.evaluate(() => document.querySelector('[data-map-first-hud]')?.getAttribute('data-calm') ?? null),
  away: await page.locator('[data-dock-away]').count(),
  taps: await page.evaluate(() => (document.querySelector('[data-dock-bar]') ? getComputedStyle(document.querySelector('[data-dock-bar]')).pointerEvents : null)),
});
const hudBack = async (page, what) => {
  const h = await hud(page);
  check(`${what}: the dock and gym pill are back and take taps`, h.dock === 1 && h.gym === 1 && h.calm === 'true' && h.away === 0 && h.taps !== 'none', JSON.stringify(h));
};
/** Milliseconds from now until the HUD says calm (the camera settled), or null after 4 s. */
const msToCalm = (page) =>
  page.evaluate(async () => {
    const t0 = performance.now();
    while (performance.now() - t0 < 4000) {
      if (document.querySelector('[data-map-first-hud]')?.getAttribute('data-calm') === 'true') return Math.round(performance.now() - t0);
      await new Promise((r) => requestAnimationFrame(r));
    }
    return null;
  });
const box = (page, sel) =>
  page.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  }, sel);
const wallLeft = (page) => page.evaluate(() => document.querySelector('[data-layer="base"] [data-walls] > [data-wall-id]').getBoundingClientRect().left);
const tsrIndex = (page) => page.evaluate(() => history.state?.__TSR_index ?? null);
const oldChrome = (page) => page.locator('nav[aria-label="Main"]').count();

async function atRest(url = '/', opts = {}) {
  const o = await M.open(b, BASE, url, { errors, ...opts });
  await M.mapReady(o.page);
  await sleep(1300);
  return o;
}
async function holdCount(page) {
  const count = page.locator('[data-zone-count]').first();
  const wallId = await count.getAttribute('data-zone-count');
  const r = await count.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await sleep(600);
  await page.mouse.up();
  await page.waitForSelector(`[data-zone-card="${wallId}"]`);
  await sleep(450);
  return wallId;
}
async function zoomIn(page) {
  const count = page.locator('[data-zone-count] [data-count-zone]').first();
  const r = await count.boundingBox();
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForSelector('[data-left-climb]', { timeout: 8000 });
  await sleep(1400);
}
/** Hold a mark with room around it and let go on Send. `skip` marks already used. Returns the climb id. */
async function flick(page, nth = 0) {
  const marks = await page.locator('[data-left-climb]').evaluateAll((els) =>
    els.flatMap((e) => {
      const r = e.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      return x > 150 && x < innerWidth - 150 && y > 160 && y < innerHeight - 260 && document.elementFromPoint(x, y)?.closest('[data-left-climb]') === e
        ? [{ x, y, id: e.getAttribute('data-climb-id') }]
        : [];
    }),
  );
  const m = marks[nth % marks.length];
  await page.mouse.move(m.x, m.y);
  await page.mouse.down();
  await sleep(500);
  const at = await page.locator('[data-petal="send"] [data-petal-label]').boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 6 });
  await sleep(200);
  await page.mouse.up();
  return m.id;
}

try {
  // ---- 1. The log bar takes the dock's place ----
  if (want('bar')) {
    const { ctx, page } = await atRest();
    await zoomIn(page);
    const dock = await box(page, '[data-dock-bar]');
    const id = await flick(page);
    await sleep(500);
    const bar = await box(page, '[data-log-bar]');
    let h = await hud(page);
    check('1 bar: its foot is the dock\'s foot', bar && dock && bar[1] + bar[3] === dock[1] + dock[3], `bar ${JSON.stringify(bar)} dock ${JSON.stringify(dock)}`);
    check('1 bar: the dock is away (no strength, no taps), the gym pill stays', h.dock === 0 && h.away === 1 && h.taps === 'none' && h.gym === 1, JSON.stringify(h));
    const youAt = await page.evaluate(() => {
      const r = document.querySelector('[data-control="you"]').getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return hit?.closest('[data-dock-bar]') ? 'dock' : hit?.closest('[data-log-bar]') ? 'bar' : hit?.tagName;
    });
    check('1 bar: where You was, a tap lands on the bar, never on the hidden dock', youAt !== 'dock', youAt);
    await jpeg(page, 'r01-bar-in-dock-place');
    // A second flick while the bar is up; sample every 100 ms until the last bar has gone: the dock never shows under a bar.
    await flick(page, 1);
    const samples = await page.evaluate(async () => {
      const out = [];
      const t0 = performance.now();
      while (performance.now() - t0 < 20000) {
        const barUp = Boolean(document.querySelector('[data-log-bar]'));
        let o = 1;
        for (let e = document.querySelector('[data-dock-bar]'); e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
        out.push([barUp, Math.round(o * 100) / 100]);
        if (!barUp && out.length > 3) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      return out;
    });
    const overlap = samples.filter(([up, o]) => up && o > 0.05).length;
    check('1 bar: across two flicks the dock never shows while a bar is up', overlap === 0, `${samples.length} samples, ${overlap} with both`);
    await sleep(700);
    await hudBack(page, '1 bar: after the last bar went');
    // Add details: the climb sheet at #rate; closing it brings the dock back.
    const id2 = await flick(page, 2);
    await page.waitForSelector('[data-log-details]');
    await page.locator('[data-log-details]').click();
    await page.waitForSelector('[data-sheet="climb"]', { timeout: 10000 });
    await sleep(900);
    const u = new URL(page.url());
    check('1 Add details: /climb/<id>#rate, the glass climb sheet, no tab bar', u.pathname === `/climb/${id2}` && u.hash === '#rate' && (await oldChrome(page)) === 0, `${u.pathname}${u.hash}`);
    await jpeg(page, 'r02-add-details-rate');
    await page.keyboard.press('Escape');
    await sleep(1000);
    check('1 Add details: Escape closes the sheet back to /', new URL(page.url()).pathname === '/' && (await page.locator('[data-sheet]').count()) === 0);
    await hudBack(page, '1 Add details: after the climb sheet closed');
    console.log(`     (first flick ${id}, details ${id2})`);
    await ctx.close();
  }

  // ---- 1b. A gym switch while the bar is up (the map body is swapped out, LogBar unmounts with no exit) ----
  if (want('gymswitch')) {
    const { ctx, page } = await atRest();
    await zoomIn(page);
    await flick(page);
    await page.waitForSelector('[data-log-bar]');
    await sleep(300);
    await page.locator('[data-control="gym"]').click();
    await page.waitForSelector('[data-gym-menu]');
    await sleep(400);
    const other = page.locator('[data-gym-menu] [role^="menuitem"]').filter({ hasNotText: /Silver Street|About this gym/ }).first();
    const otherName = (await other.textContent())?.trim();
    await other.click();
    await sleep(1500);
    await page.locator('[data-control="gym"]').click();
    await page.waitForSelector('[data-gym-menu]');
    await sleep(400);
    await page.locator('[data-gym-menu] [role^="menuitem"]').filter({ hasText: 'Silver Street' }).first().click();
    await M.mapReady(page);
    await sleep(12000); // past any bar's life
    await hudBack(page, `1b gym switch (to ${otherName} and back) with the bar up`);
    await jpeg(page, 'r03-after-gym-switch');
    await ctx.close();
  }

  // ---- 1c. A flick that takes a wall: the capture moment (switch on, game on), then Continue; phone and desktop ----
  for (const [key, still, viewport] of [
    ['capture', 'r14-capture-moment', undefined],
    ['capture-desk', 'r15-capture-moment-desktop', { width: 1280, height: 800 }],
  ]) {
    if (!want(key)) continue;
    const { ctx, page } = await atRest('/', viewport ? { viewport } : {});
    await page.route('**/api/log', (r) => {
      const body = r.request().postDataJSON();
      const wallId = M.SST.climbs.find((c) => c.id === body.sends[0].climbId)?.wallId;
      const res = {
        accepted: body.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 30 })),
        rejected: [],
        tier: { tier: 'CORE', provisional: false },
        takes: [{ wallId, from: { userId: 'u-sam', name: 'Sam', ink: null }, mine: 300, theirs: 200, heldSince: null }],
      };
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(res) });
    });
    await zoomIn(page);
    await flick(page);
    await page.waitForSelector('[data-capture-moment]', { timeout: 15000 }).catch(() => {});
    await sleep(1500);
    const up = await page.locator('[data-capture-moment]').count();
    check(`1c ${key}: a take after the Undo window brings up the capture moment`, up === 1);
    const look = await page.evaluate(() => {
      const d = document.querySelector('[data-capture-moment]');
      if (!d) return null;
      const glass = d.querySelectorAll('.vekt-glass').length;
      const h2 = d.querySelector('h2');
      const panel = d.querySelector('.vekt-glass-sheet')?.getBoundingClientRect();
      return {
        glassPieces: glass,
        titleWeight: h2 ? getComputedStyle(h2).fontWeight : null,
        buttons: [...d.querySelectorAll('button')].map((x) => x.textContent.trim()),
        panel: panel ? [Math.round(panel.x), Math.round(panel.y), Math.round(panel.width), Math.round(panel.height)] : null,
        cut: [...d.querySelectorAll('h2, p, span, button')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.slice(0, 30)),
      };
    });
    console.log(`     capture moment: ${JSON.stringify(look)}; under it ${JSON.stringify(await hud(page))}`);
    await jpeg(page, still);
    const go = page.locator('[data-capture-moment] button').filter({ hasText: /Continue/ }).first();
    if (await go.count()) {
      await go.click();
      await page.waitForSelector('[data-capture-moment]', { state: 'detached', timeout: 5000 }).catch(() => {});
      await sleep(5000); // the bar's life after the answer
      await hudBack(page, `1c ${key}: after Continue`);
    } else check(`1c ${key}: a Continue button`, false);
    await ctx.close();
  }

  // ---- 2. The queue pill ----
  if (want('queue')) {
    for (const [key, logStatus, want] of [
      ['waiting', 0, /^1 send waiting to sync$/],
      ['signin', 401, /^1 send waitingSign in to sync$/],
      ['profile', 403, /^1 send waitingFinish profile to sync$/],
      ['refused', 400, /^1 send not saved\. Log it again\.Dismiss$/],
    ]) {
      const { ctx, page } = await atRest('/', { logStatus });
      await zoomIn(page);
      await flick(page);
      await page.waitForSelector('[data-queue-pill]', { timeout: 15000 }).catch(() => {});
      await sleep(700);
      const text = await page.evaluate(() => document.querySelector('[data-queue-pill]')?.textContent ?? null);
      check(`2 queue (${key}): the pill reads ${want}`, text !== null && want.test(text), String(text));
      const fit = await page.evaluate(() => {
        const s = document.querySelector('[data-queue-pill] [role="status"]');
        const p = document.querySelector('[data-queue-pill]');
        return s && p ? { cut: s.scrollWidth > s.clientWidth + 1, w: Math.round(p.getBoundingClientRect().width), right: Math.round(p.getBoundingClientRect().right) } : null;
      });
      check(`2 queue (${key}): nothing cut short, inside the screen`, fit && !fit.cut && fit.right <= 390 - 16, JSON.stringify(fit));
      const [p, bar] = [await box(page, '[data-queue-pill]'), await box(page, '[data-log-bar]')];
      if (p && bar) check(`2 queue (${key}): 10 px above the bar`, bar[1] - (p[1] + p[3]) === 10, `pill ${JSON.stringify(p)} bar ${JSON.stringify(bar)}`);
      const barText = await page.evaluate(() => document.querySelector('[data-log-bar]')?.textContent ?? null);
      console.log(`     bar says: ${barText}`);
      await jpeg(page, `r04-queue-${key}`);
      if (key === 'refused') {
        const two = await page.evaluate(() => {
          const s = document.querySelector('[data-queue-pill] [role="status"]');
          s.textContent = '12 sends not saved. Log them again.';
          const p = document.querySelector('[data-queue-pill]').getBoundingClientRect();
          return { cut: s.scrollWidth > s.clientWidth + 1, left: Math.round(p.left), right: Math.round(p.right) };
        });
        check('2 queue (refused): "12 sends not saved. Log them again." fits beside Dismiss', !two.cut && two.left >= 16 && two.right <= 390 - 16, JSON.stringify(two));
        await page.locator('[data-queue-pill] button').filter({ hasText: 'Dismiss' }).click();
        await sleep(500);
        check('2 queue (refused): Dismiss takes the pill away', (await page.locator('[data-queue-pill]').count()) === 0);
      }
      if (key === 'signin') {
        await page.locator('[data-queue-pill] button').click();
        await sleep(1200);
        check('2 queue (signin): the action goes to /onboarding', new URL(page.url()).pathname === '/onboarding', new URL(page.url()).pathname);
        await jpeg(page, 'r05-signin-target');
      }
      if (key === 'waiting') {
        // Another player on this device: the same send, read as someone else's after a sign-in as another climber.
        await page.waitForSelector('[data-log-bar]', { state: 'detached', timeout: 16000 });
        await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...M.ME, id: 'u-other', displayName: 'Sam' }) }));
        await page.reload();
        await M.mapReady(page);
        await page.waitForSelector('[data-queue-others]', { timeout: 10000 }).catch(() => {});
        await sleep(900);
        const t = await page.evaluate(() => document.querySelector('[data-queue-pill]')?.textContent ?? null);
        check('2 queue (others): the pill reads "1 send from another player" with Discard', t === '1 send from another playerDiscard', String(t));
        const red = await page.evaluate(() => {
          const btn = [...document.querySelectorAll('[data-queue-pill] button')].find((x) => x.textContent.includes('Discard'));
          return btn ? getComputedStyle(btn).color : null;
        });
        console.log(`     Discard colour: ${red}`);
        await jpeg(page, 'r06-queue-others');
        await page.locator('[data-queue-pill] button').filter({ hasText: 'Discard' }).click();
        await sleep(800);
        check('2 queue (others): Discard takes the pill away', (await page.locator('[data-queue-pill]').count()) === 0);
      }
      await ctx.close();
    }
    // Switch off: the old strip over the tab bar, unchanged (no glass pill).
    const { ctx, page } = await atRest('/', { mapFirst: false, game: false, logStatus: 0 });
    await page.locator('[data-zone-label]').first().click();
    await page.waitForSelector('[data-left-climb]');
    await sleep(1200);
    const chips = await page.locator('[data-left-climb] rect').evaluateAll((els) =>
      els.flatMap((e) => {
        const r = e.getBoundingClientRect();
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
        return x > 190 && x < innerWidth - 190 && y > 170 && y < innerHeight - 220 ? [{ x, y }] : [];
      }),
    );
    if (chips[0]) {
      await page.mouse.move(chips[0].x, chips[0].y);
      await page.mouse.down();
      await sleep(450);
      const at = await page.locator('[data-petal="send"] [data-petal-label]').boundingBox();
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 6 });
      await sleep(200);
      await page.mouse.up();
      await page.waitForSelector('[data-queue-banner]', { timeout: 15000 }).catch(() => {});
      await sleep(600);
      const t = await page.evaluate(() => document.querySelector('[data-queue-banner]')?.textContent ?? null);
      check('2 queue, switch off: the old strip says "1 send waiting to sync", no glass pill', t === '1 send waiting to sync' && (await page.locator('[data-queue-pill]').count()) === 0, String(t));
      const bar = await page.evaluate(() => document.querySelector('[data-log-bar]')?.textContent ?? null);
      console.log(`     switch-off bar says: ${bar}`);
      await jpeg(page, 'r07-queue-switch-off');
    } else check('2 queue, switch off: a chip to hold', false);
    await ctx.close();
  }

  // ---- 3. The zone card ----
  if (want('zone')) {
    const { ctx, page } = await atRest();
    const i0 = await tsrIndex(page);
    const wallId = await holdCount(page);
    check('3 zone: the card has its own history entry', (await tsrIndex(page)) === i0 + 1, `${i0} -> ${await tsrIndex(page)}`);
    const w0 = await wallLeft(page);
    await page.locator(`[data-zone-card="${wallId}"] button`).filter({ hasText: 'Show its climbs' }).click();
    const calmIn = await msToCalm(page);
    await sleep(1200);
    const moved = Math.round((await wallLeft(page)) - w0);
    check('3 zone: "Show its climbs" closes the card, glides to the wall, and takes the entry off', (await page.locator('[data-zone-card]').count()) === 0 && Math.abs(moved) > 40 && (await tsrIndex(page)) === i0, `moved ${moved} px, index ${await tsrIndex(page)}`);
    const focus = await page.evaluate((id) => {
      const el = document.querySelector(`[data-layer="base"] [data-walls] > [data-wall-id="${id}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2), w: Math.round(r.width) };
    }, wallId);
    check('3 zone: that wall is on screen, framed', focus && focus.cx > 0 && focus.cx < 390 && focus.cy > 60 && focus.cy < 844 - 100, JSON.stringify(focus));
    await jpeg(page, 'r08-zone-glide');
    await page.locator('[data-control="back"]').click();
    await sleep(1500);
    await holdCount(page);
    await page.goBack();
    await sleep(600);
    check('3 zone: Back closes the card, at /, same entry as before', (await page.locator('[data-zone-card]').count()) === 0 && new URL(page.url()).pathname === '/' && (await tsrIndex(page)) === i0);
    await holdCount(page);
    await page.keyboard.press('Escape');
    await sleep(600);
    check('3 zone: Escape closes the card and takes its entry off', (await page.locator('[data-zone-card]').count()) === 0 && (await tsrIndex(page)) === i0, `index ${await tsrIndex(page)}`);
    await holdCount(page);
    await page.mouse.click(370, 700);
    await sleep(600);
    check('3 zone: a tap off closes the card and takes its entry off', (await page.locator('[data-zone-card]').count()) === 0 && (await tsrIndex(page)) === i0, `index ${await tsrIndex(page)}`);
    await hudBack(page, '3 zone: after the card');
    console.log(`     calm ${calmIn} ms after "Show its climbs"`);
    await ctx.close();
  }

  // ---- 4. The gym sheet's wall rows ----
  if (want('gym')) {
    const { ctx, page } = await atRest('/gym/sst');
    await page.waitForSelector('[data-sheet="gym"] [data-row^="wall-"]');
    await sleep(900);
    const row = page.locator('[data-sheet="gym"] [data-row^="wall-"]').nth(1);
    const wallId = (await row.getAttribute('data-row')).replace(/^wall-/, '');
    await row.scrollIntoViewIfNeeded();
    await row.click();
    const t0 = Date.now();
    await page.waitForFunction(() => !document.querySelector('[data-sheet]'), null, { timeout: 4000 }).catch(() => {});
    await sleep(1800);
    check('4 gym: a wall row closes the sheet, at /', (await page.locator('[data-sheet]').count()) === 0 && new URL(page.url()).pathname === '/');
    const focus = await page.evaluate((id) => {
      const el = document.querySelector(`[data-layer="base"] [data-walls] > [data-wall-id="${id}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) };
    }, wallId);
    check(`4 gym: the camera is on that wall (${wallId})`, focus && focus.cx > 0 && focus.cx < 390 && focus.cy > 60 && focus.cy < 744 && (await page.locator('[data-control="back"]').count()) === 1, JSON.stringify(focus));
    await hudBack(page, '4 gym: after the sheet closed');
    console.log(`     ${Date.now() - t0} ms`);
    await jpeg(page, 'r09-gym-row-glide');
    await ctx.close();
  }

  // ---- 5. ?wall= ----
  if (want('wall')) {
    const id = 'sst-w4492';
    const { ctx, page } = await atRest(`/?wall=${id}`);
    await sleep(1500);
    const focus = await page.evaluate((w) => {
      const el = document.querySelector(`[data-layer="base"] [data-walls] > [data-wall-id="${w}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) };
    }, id);
    check('5 ?wall, switch on: no wall sheet, the param is gone, the camera is on that wall', (await page.locator('[data-wall-sheet]').count()) === 0 && !new URL(page.url()).searchParams.has('wall') && focus && focus.cx > 0 && focus.cx < 390 && focus.cy > 60 && focus.cy < 744, JSON.stringify(focus));
    await hudBack(page, '5 ?wall');
    await ctx.close();
    const off = await atRest(`/?wall=${id}`, { mapFirst: false });
    await sleep(800);
    check('5 ?wall, switch off: the old wall sheet, as before', (await off.page.locator('[data-wall-sheet]').count()) === 1 && (await oldChrome(off.page)) === 1);
    await off.ctx.close();
  }

  // ---- 6. Addresses ----
  if (want('routes')) {
    for (const [u, sheet, at] of [['/stack', null, '/'], ['/settings/delete', 'settings', '/settings/delete'], ['/feed?view=crew', 'feed', '/feed'], ['/feed?view=gym', 'feed', '/feed'], ['/?log=true', null, '/']]) {
      const { ctx, page } = await M.open(b, BASE, u, { errors });
      await M.mapReady(page);
      await sleep(1300);
      const s = await page.evaluate(() => document.querySelector('[data-sheet]')?.getAttribute('data-sheet') ?? null);
      const p = new URL(page.url());
      const logList = await page.locator('[data-log-title], [data-log-list]').count();
      const crew = await page.getByText(/^Crew$/).count();
      check(`6 ${u}, switch on: ${sheet ? `the ${sheet} sheet` : 'the bare map'} at ${at}, no tab bar, no old Log list, no Crew segment`, s === sheet && p.pathname === at && (await oldChrome(page)) === 0 && logList === 0 && crew === 0, `sheet ${s}, at ${p.pathname}${p.search}, log list ${logList}, crew ${crew}`);
      if (u === '/?log=true') await jpeg(page, 'r10-log-true-switch-on');
      if (u === '/stack') {
        await page.goBack().catch(() => {});
        await sleep(500);
        console.log(`     Back from /stack lands on: ${page.url()}`);
      }
      await ctx.close();
    }
    for (const [u, sel] of [['/stack', null], ['/settings/delete', null], ['/feed?view=crew', null]]) {
      const { ctx, page } = await M.open(b, BASE, u, { errors, mapFirst: false });
      await sleep(2500);
      const p = new URL(page.url());
      check(`6 ${u}, switch off: the old page with the tab bar at ${u.split('?')[0]}`, p.pathname === u.split('?')[0] && (await oldChrome(page)) === 1 && (await page.locator('[data-sheet]').count()) === 0, `at ${p.pathname}`);
      await ctx.close();
    }
  }

  // ---- 7. The Layers menu ----
  if (want('layers')) {
    const { ctx, page } = await atRest();
    await page.locator('[data-control="layers"]').click();
    await page.waitForSelector('[data-layers-menu]');
    await sleep(700);
    const menu = await box(page, '[data-layers-menu]');
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-layers-menu] [role="radio"]')].map((r) => r.textContent.trim()));
    const icons = await page.evaluate(() => [...document.querySelectorAll('[data-layers-menu] [role="radio"]')].map((r) => r.querySelector('svg')?.getAttribute('data-icon') ?? r.querySelector('svg path')?.getAttribute('d')?.slice(0, 18) ?? null));
    check('7 layers: 272 px, four rows Thermal / Friends tonight / Mine / Projects', menu?.[2] === 272 && rows.length === 4 && /^Thermal/.test(rows[0]) && /^Friends tonight/.test(rows[1]), `${JSON.stringify(menu)} ${JSON.stringify(rows)}`);
    console.log(`     row icons: ${JSON.stringify(icons)}`);
    await jpeg(page, 'r11-layers'); // before the room test below writes into the row
    // Room for "N sends": put a three-digit count in the friends row's detail and look for a cut label. With no layer on;
    // scratchpad layers-room.mjs found "12 sends" cuts "Friends tonight" (111/117 px) once a layer is ticked.
    const room = await page.evaluate(() => {
      const row = [...document.querySelectorAll('[data-layers-menu] [role="radio"]')].find((r) => r.textContent.includes('Friends tonight'));
      if (!row) return null;
      const leaves = [...row.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim() !== '');
      const detail = leaves.find((e) => /^\d+$/.test(e.textContent.trim()));
      if (!detail) return { detail: null, leaves: leaves.map((e) => e.textContent) };
      const out = {};
      for (const t of ['12 sends', '123 sends']) {
        detail.textContent = t;
        out[t] = leaves.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
      }
      return out;
    });
    console.log(`     cut with a longer detail: ${JSON.stringify(room)}`);
    await ctx.close();
  }

  // ---- 8. The log-when picker ----
  if (want('when')) {
    for (const on of [true, false]) {
      const { ctx, page } = await M.open(b, BASE, `/lab/preview/w2-shell2?mapfirst=${on ? 1 : 0}`, { errors, mapFirst: on });
      await page.waitForSelector('[data-tick]');
      await page.locator('[data-tick]').click();
      await page.waitForSelector('[data-log-when="today"]');
      await sleep(700);
      const day = await page.evaluate(() => {
        const input = document.querySelector('[data-log-when="pick"]');
        return input.min < input.max ? input.min.slice(0, 8) + String(Math.min(28, Number(input.max.slice(8)) - 3)).padStart(2, '0') : null;
      });
      // Pick a day through the native input (as the phone's date wheel sets it), then go back to Today.
      await page.locator('[data-log-when="pick"]').fill(day);
      await sleep(500);
      const picked = await page.evaluate(() => {
        const input = document.querySelector('[data-log-when="pick"]');
        const chip = input.parentElement;
        const today = document.querySelector('[data-log-when="today"]');
        return {
          label: document.querySelector('[data-log-when-label]')?.textContent,
          filled: chip.className.includes('vekt-glass-fill') || chip.getAttribute('data-picked') === 'true',
          todayOn: today.getAttribute('aria-pressed'),
          sameRow: Math.abs(chip.getBoundingClientRect().top - today.getBoundingClientRect().top) < 2,
          hit: document.elementFromPoint(chip.getBoundingClientRect().left + 10, chip.getBoundingClientRect().top + 10) === input,
        };
      });
      check(`8 picker, switch ${on ? 'on' : 'off'}: a picked day shows in words, its chip on, Today off, same row, the chip still opens the input`, picked.label !== 'Pick a date' && picked.filled && picked.todayOn === 'false' && picked.sameRow && picked.hit, JSON.stringify(picked));
      if (on) await jpeg(page, 'r12-picker-picked');
      await page.locator('[data-log-when="today"]').click();
      await sleep(400);
      const back = await page.evaluate(() => ({ today: document.querySelector('[data-log-when="today"]').getAttribute('aria-pressed'), label: document.querySelector('[data-log-when-label]')?.textContent }));
      check(`8 picker, switch ${on ? 'on' : 'off'}: Today again`, back.today === 'true' && back.label === 'Pick a date', JSON.stringify(back));
      const cls = await page.evaluate(() => document.querySelector('[data-log-when="today"]').className);
      check(`8 picker, switch ${on ? 'on: glass' : 'off: the old chip'}`, on ? cls.includes('vekt-glass') && !cls.includes('vekt-chip') : cls.includes('vekt-chip') && !cls.includes('vekt-glass'), cls.slice(0, 60));
      await ctx.close();
    }
  }

  // ---- 10. The dock and gym pill come back, and how fast (the backstop is 1.5 s; a real settle is well under it) ----
  if (want('back')) {
    const { ctx, page } = await atRest();
    for (const how of ['close', 'back', 'escape', 'drag']) {
      await page.locator('[data-control="you"]').click();
      await page.waitForSelector('[data-sheet="you"]');
      await sleep(900);
      const t0 = Date.now();
      if (how === 'close') await page.locator('[data-sheet="you"] button[aria-label="Close"]').first().click();
      if (how === 'back') await page.goBack();
      if (how === 'escape') await page.keyboard.press('Escape');
      if (how === 'drag') {
        const g = await page.locator('[data-sheet="you"] [data-sheet-handle]').first().boundingBox();
        await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
        await page.mouse.down();
        await page.mouse.move(g.x + g.width / 2, g.y + 700, { steps: 12 });
        await page.mouse.up();
      }
      await page.waitForFunction(() => !document.querySelector('[data-sheet]'), null, { timeout: 4000 }).catch(() => {});
      await sleep(600);
      check(`10 a sheet closed by ${how}: at /`, new URL(page.url()).pathname === '/' && (await page.locator('[data-sheet]').count()) === 0, `${Date.now() - t0} ms`);
      await hudBack(page, `10 after ${how}`);
    }
    // A zoom: time to calm from the last wheel tick.
    const vp = { w: 390, h: 844 };
    await page.mouse.move(vp.w / 2, vp.h / 2);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -300);
    const zoomCalm = await msToCalm(page);
    check('10 a zoom: calm again well before the 1.5 s backstop', zoomCalm !== null && zoomCalm < 1300, `${zoomCalm} ms after the last wheel tick`);
    await sleep(500);
    await hudBack(page, '10 after a zoom');
    await ctx.close();
    // A pinch with real touches.
    const t = await atRest('/', { touch: true });
    const cdp = await t.ctx.newCDPSession(t.page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) });
    await touch('touchStart', [[160, 420], [230, 420]]);
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', [[160 - i * 6, 420 - i * 3], [230 + i * 6, 420 + i * 3]]);
      await sleep(16);
    }
    const mid = await hud(t.page);
    check('10 mid-pinch: dock and gym pill step away', mid.dock === 0 && mid.gym === 0 && mid.calm === 'false', JSON.stringify(mid));
    await touch('touchEnd', []);
    const pinchCalm = await msToCalm(t.page);
    check('10 a pinch: calm again well before the 1.5 s backstop', pinchCalm !== null && pinchCalm < 1300, `${pinchCalm} ms after the lift`);
    await sleep(500);
    await hudBack(t.page, '10 after a pinch');
    // A one-finger pan with a fling.
    await touch('touchStart', [[200, 500]]);
    for (let i = 1; i <= 8; i++) {
      await touch('touchMove', [[200 - i * 14, 500 - i * 6]]);
      await sleep(16);
    }
    await touch('touchEnd', []);
    const panCalm = await msToCalm(t.page);
    check('10 a pan with a fling: calm again before the 1.5 s backstop', panCalm !== null && panCalm < 1400, `${panCalm} ms after the lift`);
    await sleep(500);
    await hudBack(t.page, '10 after a pan');
    await jpeg(t.page, 'r13-after-pinch-pan');
    await t.ctx.close();
  }
} finally {
  await b.close();
  console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
  console.log(failed ? `${failed} check(s) failed` : 'every check passed');
}
