// The kit2 reviewer's own checks (glass swarm wave 2, review pass): the paths the builder's kit2-capture.mjs did not
// exercise. 390x844 at DPR 2, GPU raster, the API mocked (kit2-mock.mjs for the climber side, setter-entry-close.spec's
// routes for the setter side). Touches are CDP touch events (real touch-action and scrolling); `hold` waits real time so
// press timers fire as on a phone. Each check prints ok or FAIL with what it saw.
//   node kit2-review.mjs [setter] [focus] [restore] [helix] [menu] [kit] [hostclose]    needs vite on PORT (5407)
import fs from 'node:fs';
import { BASE, CLIMB, ROOT, jpeg, launch, sleep } from './kit2-mock.mjs';

const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/w2-kit2`;
const SCRATCH = process.env.SCRATCH ?? '/private/tmp/claude-501/s/093841890009/scratchpad/kit2-review';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SCRATCH, { recursive: true });
const want = process.argv.slice(2);
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);
const { browser, open, errors } = await launch();

/**
 * One finger: down at `from`, still for `hold` ms (real time), then `steps` moves 16 ms apart to `to`, then up after
 * `rest` ms (0 = a flick). Event times are real time plus the planned offsets, so the page's timers and its event
 * timeStamps agree.
 */
async function finger(page, from, to, { hold = 0, steps = 12, rest = 120 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const t0 = Date.now();
  const send = async (type, pts, ms) => {
    const wait = t0 + ms - Date.now();
    if (wait > 0) await sleep(wait);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts, timestamp: (t0 + ms) / 1000 });
  };
  const at = ([x, y]) => [{ x, y, id: 1 }];
  await send('touchStart', at(from), 0);
  for (let i = 1; i <= steps; i++) await send('touchMove', at([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]), hold + i * 16);
  await send('touchEnd', [], hold + steps * 16 + (rest || 8));
  await cdp.detach();
}
const settled = () => sleep(900);

/** Brings an open sheet to half on its grabber: a mouse drag, or a finger with `touch`. */
async function toHalf(page, name, touch = false) {
  const read = () => page.$eval(`[data-sheet="${name}"]`, (s) => s.getAttribute('data-detent'));
  if ((await read()) === 'half') return;
  const h = await page.locator(`[data-sheet="${name}"] [data-sheet-handle]`).boundingBox();
  const [x, y] = [h.x + h.width / 2, h.y + 8];
  if (touch) await finger(page, [x, y], [x, y + 130], { steps: 8, rest: 160 });
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(x, y + (130 * i) / 8);
      await sleep(16);
    }
    await page.mouse.up();
  }
  await settled();
}

// My profile's progress and sessions (all-capture.mjs's shapes, fewer of them), and any one session's page.
const DAYS = ['2026-12-13', '2026-12-11', '2026-12-09', '2026-12-06', '2026-12-03', '2026-11-30', '2026-11-27', '2026-11-24'];
const PROGRESS = {
  pyramid: { d30: { sends: 41, flashes: 12, hardest: 6, rows: [] }, d90: { sends: 120, flashes: 30, hardest: 6, rows: [] }, all: { sends: 312, flashes: 88, hardest: 6, rows: [] } },
  bests: {}, currentRun: 9, wallsSent: [],
};
const SESSIONS = {
  sessions: DAYS.map((day, i) => ({ gym: 'sst', day, start: Date.parse(`${day}T23:00:00Z`), end: Date.parse(`${day}T23:59:00Z`), sends: 5 + i, flashes: 1, scored: 5 + i, xp: 150, walls: [], climbs: [], tries: 9 + i })),
  weeks: [6, 9, 4, 11, 7, 12, 9, 14].map((sends, i) => ({ weekStart: DAYS[7 - i], sends })),
};
async function profileApi(page) {
  const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/me/progress', (r) => json(r, PROGRESS));
  await page.route('**/api/me/sessions', (r) => json(r, SESSIONS));
}

// ----- the setter side: setter-entry-close.spec.ts's mocked admin, one wall, a planned set of two climbs -----
const floor = JSON.parse(fs.readFileSync(`${ROOT}/apps/web/src/setter/sstFloor.fixture.json`, 'utf8'));
const W = floor.walls.find((w) => w.id === 'sst-w4505');
const ME = { id: 'st-me', email: 'me@vekt.test', name: 'Mathew', role: 'admin', joined: true };
const COLORS = [{ id: 'co-blu', name: 'Blue', hex: '#3B7CF0', hex2: null, gradeStart: 3, gradeEnd: 4, sort: 0, family: 'cool' }];
const TAGS = [
  ['holds-crimp', 'Crimp', 'grip', 'hand-paper'],
  ['terrain-slab', 'Slab', 'style', 'arrow-up'],
  ['movement-dyno', 'Dyno', 'movement', 'child'],
].map(([key, name, type, icon], i) => ({ id: `tag-${i}`, key, name, type, color: '#6e56cf', icon, builtin: true, retired: false }));
const setterClimb = (pos, pin = null) => ({
  id: `cl-${pos}`, setId: 'set-new', wallId: W.id, colorId: 'co-blu', grade: 3, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0,
  notes: null, name: null, gem: false, benchmark: false, points: null, pin, dateSet: null, live: false, stripped: false, version: 1,
  claimedBy: ME.id, stretch: 0, pos,
});
function setterAnswer(path, climbs) {
  if (path === '/me') return { email: ME.email, gyms: [{ slug: 'sst', name: 'Silver Street', role: 'admin' }] };
  if (path === '/gyms/sst') return { slug: 'sst', name: 'Silver Street', role: 'admin', runByVekt: true, staleWeeks: 6, walls: [{ id: W.id, name: W.name, setDate: null, climbs: 0, pending: true, stale: false }], colors: COLORS, staff: [ME] };
  if (path === '/gyms/sst/tags') return TAGS;
  if (path === '/gyms/sst/ropes') return { staleWeeksRope: null, limitWeeksRope: null, walls: [{ id: W.id, kind: 'boulder', anchorStart: null, anchorEnd: null, places: null, stretchSize: 4 }], blends: [], climbs: {} };
  if (path === '/media/status') return { enabled: false };
  if (path === `/walls/${W.id}`)
    return {
      id: W.id, name: W.name, gymSlug: 'sst', polyline: W.polyline, zone: W.zone, labelAt: W.labelAt, pads: [], parts: W.parts ?? null,
      current: null, pending: { id: 'set-new', name: 'Reset', setDate: Date.now(), notes: null, status: 'pending', climbs }, past: [], ageDays: null, rotationWeeks: 6, rev: 'r1',
    };
  const one = climbs.find((c) => path === `/climbs/${c.id}`);
  if (one) return one;
  if (/^\/climbs\/[^/]+\/walls$/.test(path)) return { walls: [{ id: W.id, name: W.name }], logged: false };
  return undefined;
}
async function openSetterEntry(climbs) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`setter: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`setter: pageerror ${e}`));
  await page.route('**/api/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' }));
  await page.route('**/api/setter/**', (r) => {
    const url = new URL(r.request().url());
    const body = r.request().method() === 'GET' ? setterAnswer(url.pathname.replace(/^\/api\/setter/, ''), climbs) : {};
    if (body === undefined) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
  await page.goto(`${BASE}/setter/sst/wall/${W.id}?set=set-new`);
  await page.locator('[data-climb-card="cl-0"] button').first().tap();
  const sheet = page.locator('[role="dialog"][aria-label="Finish climb"] [data-sheet="setter"]');
  await sheet.getByRole('button', { name: 'Crimp', exact: true }).waitFor({ timeout: 20000 });
  await settled();
  return { ctx, page, sheet };
}
const sheetBox = (page, sel) =>
  page.$eval(sel, (s) => ({ detent: s.getAttribute('data-detent'), top: Math.round(s.getBoundingClientRect().top) })).catch(() => null);

const runs = {
  // A setter sheet's refused close, and a held dot dragged inside a sheet.
  setter: async () => {
    {
      const { ctx, page, sheet } = await openSetterEntry([setterClimb(0), setterClimb(1)]);
      const sel = '[role="dialog"][aria-label="Finish climb"] [data-sheet="setter"]';
      const before = await sheetBox(page, sel);
      await sheet.getByRole('button', { name: 'Crimp', exact: true }).tap();
      await sleep(300);
      // On the Setter row (a plain row: the date field above it keeps its own drags).
      const row = await sheet.getByRole('button', { name: /^Setter/ }).boundingBox();
      const scroll0 = await sheet.locator('[data-sheet-body]').evaluate((b) => b.scrollTop);
      // A flick down on the content from its top, far enough to close it.
      await finger(page, [195, row.y + row.height / 2], [195, row.y + row.height / 2 + 420], { steps: 10, rest: 0 });
      await sleep(1600);
      const after = await sheetBox(page, sel);
      const alert = sheet.getByRole('alert');
      const asked = (await alert.count()) > 0;
      const shown = asked ? await alert.evaluate((a) => { const r = a.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }) : false;
      check(
        'setter entry sheet, not saved: a flick down on its content asks "Close without saving?" with the question on the screen, and the sheet goes back to the height it had',
        asked && shown && after?.detent === before?.detent,
        `before ${JSON.stringify(before)} after ${JSON.stringify(after)} scroll0 ${scroll0} asked ${asked} onScreen ${shown}`,
      );
      await page.screenshot({ path: `${SCRATCH}/setter-refused-close.png` });
      await jpeg(page, `${OUT}/review-setter-refused-close.jpg`);
      await ctx.close();
    }
    {
      // As loaded (nothing to lose): a flick down on the content closes it.
      const { ctx, page, sheet } = await openSetterEntry([setterClimb(0), setterClimb(1)]);
      const sel = '[role="dialog"][aria-label="Finish climb"] [data-sheet="setter"]';
      const dirty = await sheet.getByRole('button', { name: 'Crimp', exact: true }).getAttribute('aria-pressed');
      const r2 = await sheet.getByRole('button', { name: /^Setter/ }).boundingBox();
      await finger(page, [195, r2.y + r2.height / 2], [195, r2.y + r2.height / 2 + 420], { steps: 10, rest: 0 });
      await sleep(1200);
      const gone = (await page.locator(sel).count()) === 0;
      check('setter entry sheet, as loaded: a flick down on its content closes it', gone, `crimp pressed ${dirty}, gone ${gone}`);
      await ctx.close();
    }
    {
      // The Location row: a placed climb's dot, held 300 ms (the setter's hold is 250 ms) and dragged down the wall.
      const { ctx, page, sheet } = await openSetterEntry([setterClimb(0, [2, 1]), setterClimb(1)]);
      const sel = '[role="dialog"][aria-label="Finish climb"] [data-sheet="setter"]';
      await sheet.getByRole('button', { name: /^Location/ }).tap();
      await page.waitForSelector(`${sel} [data-dot-handle]`, { timeout: 10000 });
      // The content stays at its top (the dot is on the screen there): the case where the sheet could take a pull down.
      await settled();
      const dot = await page.locator(`${sel} [data-dot-handle]`).boundingBox();
      const before = await sheetBox(page, sel);
      const scroll0 = await sheet.locator('[data-sheet-body]').evaluate((b) => b.scrollTop);
      const c = [dot.x + dot.width / 2, dot.y + dot.height / 2];
      // Watch the dot while the finger moves: the hook draws it at the finger (drag.spot) during the drag.
      await page.evaluate((sel) => {
        window.__dot = [];
        const tick = () => {
          const d = document.querySelector(`${sel} [data-dot-handle]`);
          const s = document.querySelector(sel);
          if (d && s) window.__dot.push({ cy: Math.round(d.getBoundingClientRect().top), top: Math.round(s.getBoundingClientRect().top) });
          if (window.__dot.length < 400) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, sel);
      await finger(page, c, [c[0], c[1] + 70], { hold: 270, steps: 10, rest: 150 });
      await settled();
      const trace = await page.evaluate(() => window.__dot);
      const after = await sheetBox(page, sel);
      const scroll1 = await sheet.locator('[data-sheet-body]').evaluate((b) => b.scrollTop);
      const sheetMoved = Math.max(...trace.map((t) => t.top)) - Math.min(...trace.map((t) => t.top));
      const dotMoved = Math.max(...trace.map((t) => t.cy)) - Math.min(...trace.map((t) => t.cy));
      check(
        'setter Location row: a dot held 270 ms (the setter hold is 250) and dragged 70 px down moves the dot; the sheet stays put',
        sheetMoved < 3 && dotMoved > 20 && after?.detent === before?.detent && scroll1 === scroll0,
        `sheet moved ${sheetMoved}px, dot moved ${dotMoved}px, detent ${before?.detent}->${after?.detent}, scroll ${scroll0}->${scroll1}`,
      );
      await jpeg(page, `${OUT}/review-setter-dot-drag.jpg`);
      await ctx.close();
    }
  },

  // A mouse press on a row cut off at the screen's bottom, with the sheet at half: the row's click must still land.
  // Settings (it opens at full) is brought to half on its grabber, as mapfirst-shell.spec.ts does.
  focus: async () => {
    for (const wide of [false, true]) {
      const { ctx, page } = await open('/settings', { wide });
      await page.waitForSelector('[data-sheet="settings"]', { timeout: 20000 });
      await settled();
      await toHalf(page, 'settings');
      // The first row whose top is on the screen and whose bottom is below it.
      const cut = await page.evaluate(() => {
        const body = document.querySelector('[data-sheet="settings"] [data-sheet-body]');
        const rows = [...body.querySelectorAll('button[data-row]')];
        let r = rows.find((b) => { const x = b.getBoundingClientRect(); return x.top < innerHeight - 14 && x.bottom > innerHeight; });
        if (!r) {
          // None across the edge: scroll the list so the first row below the screen starts 20 px above its bottom.
          r = rows.find((b) => b.getBoundingClientRect().top > innerHeight - 20);
          if (r) body.scrollTop += r.getBoundingClientRect().top - (innerHeight - 20);
        }
        if (!r) return null;
        // Did the click reach the row itself? Caught at the row, and kept from doing anything (no sign-out, no page).
        window.__clicked = false;
        r.addEventListener('click', (e) => { window.__clicked = true; e.stopPropagation(); e.preventDefault(); });
        return { row: r.getAttribute('data-row'), top: Math.round(r.getBoundingClientRect().top), vh: innerHeight, scroll: Math.round(body.scrollTop) };
      });
      if (!cut) {
        check(`${wide ? 'wide' : 'phone'}: a Settings row cut off at the bottom at half`, false, 'none');
        await ctx.close();
        continue;
      }
      await page.mouse.move(wide ? 140 : 195, cut.top + 7);
      await page.mouse.down();
      await sleep(140); // a click's own length on a trackpad
      await page.mouse.up();
      await settled();
      const st = await page.evaluate(() => ({ clicked: window.__clicked, detent: document.querySelector('[data-sheet="settings"]').getAttribute('data-detent') }));
      check(`${wide ? 'wide' : 'phone'}: a mouse click on the "${cut.row}" row cut off at the screen's bottom (Settings at half) reaches the row`, st.clicked === true, `row ${JSON.stringify(cut)}, clicked ${st.clicked}, detent ${st.detent}`);
      if (!wide) {
        // The keyboard: Tab onto a row below the screen raises the sheet to full.
        await page.goto(`${BASE}/settings`);
        await page.waitForSelector('[data-sheet="settings"]', { timeout: 20000 });
        await settled();
        await toHalf(page, 'settings');
        await page.locator('[data-sheet="settings"] [data-sheet-body] button').first().focus();
        let raised = false;
        let steps = 0;
        for (; steps < 40 && !raised; steps++) {
          await page.keyboard.press('Tab');
          await sleep(80);
          raised = (await page.$eval('[data-sheet="settings"]', (s) => s.getAttribute('data-detent'))) === 'full';
        }
        const f = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { row: a.getAttribute('data-row') ?? a.textContent.trim().slice(0, 24), bottom: Math.round(r.bottom), vh: innerHeight }; });
        check('phone: Tab through Settings at half: focus reaching a row below the screen raises it to full, and the row is on the screen', raised && f.bottom <= f.vh, `after ${steps} Tabs: ${JSON.stringify(f)}`);
      }
      await ctx.close();
    }
  },

  // The profile sheet (pages: you/SheetPages.tsx): from half, one drag up runs into the sessions; push one, Back: the
  // profile comes back at the same scroll.
  restore: async () => {
    const { ctx, page } = await open('/profile', { touch: true });
    await profileApi(page);
    await page.reload();
    await page.waitForSelector('[data-sheet="profile"] [data-row^="session"], [data-sheet="profile"] [data-session-row]', { timeout: 20000 }).catch(() => null);
    await settled();
    await toHalf(page, 'profile', true);
    await finger(page, [195, 790], [195, 150], { steps: 14, rest: 140 });
    await settled();
    const s1 = await page.$eval('[data-sheet="profile"]', (s) => ({ detent: s.getAttribute('data-detent'), scroll: Math.round(s.querySelector('[data-sheet-body]').scrollTop) }));
    check('profile at half: one touch drag up takes it to full and runs on into the page', s1.detent === 'full' && s1.scroll > 0, JSON.stringify(s1));
    const row = await page.evaluate(() => {
      const on = document.querySelector('[data-sheet="profile"] [data-sheet-body] button[data-row^="session-"]');
      if (!on) return null;
      on.scrollIntoView({ block: 'center' });
      on.setAttribute('data-review-pick', '1');
      return on.getAttribute('data-row');
    });
    if (!row) {
      check('profile: a session row to push', false, 'none');
      await ctx.close();
      return;
    }
    // Let the scroll settle where the drag left it before reading it again.
    await sleep(400);
    const s1b = await page.$eval('[data-sheet="profile"] [data-sheet-body]', (b) => Math.round(b.scrollTop));
    const room1 = await page.$eval('[data-sheet="profile"] [data-sheet-body]', (b) => b.scrollHeight - b.clientHeight);
    await page.locator('[data-review-pick]').tap();
    await settled();
    const pushed = await page.$$eval('[data-sheet="profile"] [data-sheet-page]', (els) => els.map((e) => e.getAttribute('data-sheet-page')).join());
    await page.locator('[data-sheet="profile"] [data-control="back"]').first().tap();
    await settled();
    const s2 = await page.$eval('[data-sheet="profile"]', (s) => { const b = s.querySelector('[data-sheet-body]'); return { detent: s.getAttribute('data-detent'), scroll: Math.round(b.scrollTop), room: b.scrollHeight - b.clientHeight }; });
    check(`profile: push "${row}" (page ${pushed}) and Back: the profile comes back at the same scroll (you/SheetPages.tsx; 47 px short with the kit's content gestures switched off too)`, Math.abs(s2.scroll - s1b) <= 2 && s2.detent === 'full', `${s1b} (room ${room1}) -> ${JSON.stringify(s2)}`);
    await ctx.close();
  },

  // The profile sheet at half: a vertical drag that starts on the DNA helix raises the sheet (the helix lets vertical
  // pans go); a sideways one turns the helix and leaves the sheet where it is.
  helix: async () => {
    const { ctx, page } = await open('/profile', { touch: true });
    await profileApi(page);
    await page.reload();
    await page.waitForSelector('[data-sheet="profile"] [data-helix-frame]', { timeout: 20000 });
    await settled();
    await toHalf(page, 'profile', true);
    const frame = await page.locator('[data-sheet="profile"] [data-helix-frame]').boundingBox();
    const d0 = await page.$eval('[data-sheet="profile"]', (s) => s.getAttribute('data-detent'));
    // On the screen part of the frame.
    const y = Math.min(frame.y + 120, 800);
    const sideways = await page.$eval('[data-sheet="profile"]', (s) => Math.round(s.getBoundingClientRect().top));
    await finger(page, [120, y], [300, y + 4], { steps: 12, rest: 140 });
    await settled();
    const afterSide = await page.$eval('[data-sheet="profile"]', (s) => ({ detent: s.getAttribute('data-detent'), top: Math.round(s.getBoundingClientRect().top) }));
    check('profile at half: a sideways drag on the helix leaves the sheet where it is', afterSide.detent === d0 && Math.abs(afterSide.top - sideways) < 3, `${d0}/${sideways} -> ${JSON.stringify(afterSide)}`);
    await finger(page, [195, y], [195, y - 300], { steps: 12, rest: 140 });
    await settled();
    const d1 = await page.$eval('[data-sheet="profile"]', (s) => s.getAttribute('data-detent'));
    check('profile at half: a drag up that starts on the helix raises the sheet to full', d0 === 'half' && d1 === 'full', `${d0} -> ${d1}, frame top ${Math.round(frame.y)}`);
    await jpeg(page, `${SCRATCH}/profile-helix-full.jpg`);
    await ctx.close();
  },

  // The gym menu with the switch on (checkable gyms, keyboard, About this gym), and with ?mapfirst=0 (a radio group).
  menu: async () => {
    {
      const { ctx, page } = await open('/');
      await page.waitForSelector('[data-control="gym"]', { timeout: 20000 });
      await settled();
      await page.locator('[data-control="gym"]').click();
      await page.waitForSelector('[data-gym-menu]');
      await sleep(500);
      const rows = await page.$$eval('[data-gym-menu] [data-menu-row]', (els) => els.map((e) => ({ id: e.getAttribute('data-menu-row'), role: e.getAttribute('role'), checked: e.getAttribute('aria-checked'), focused: e === document.activeElement })));
      check('on: gyms are menuitemradio, Silver Street checked and focused; About this gym a menuitem', rows.length === 3 && rows[0].role === 'menuitemradio' && rows[0].checked === 'true' && rows[0].focused && rows[1].role === 'menuitemradio' && rows[1].checked === 'false' && rows[2].role === 'menuitem' && rows[2].checked === null, JSON.stringify(rows));
      await page.keyboard.press('ArrowDown');
      const f = await page.evaluate(() => document.activeElement?.getAttribute('data-menu-row'));
      await page.keyboard.press('Enter');
      await sleep(900);
      const name = await page.locator('[data-control="gym"]').textContent();
      check('on: ArrowDown then Enter picks Memorial City; the menu closes and the pill says Memorial City', f === 'memorial' && /Memorial City/.test(name ?? '') && (await page.locator('[data-gym-menu]').count()) === 0, `focus ${f}, pill "${name}"`);
      await page.locator('[data-control="gym"]').click();
      await page.waitForSelector('[data-gym-menu]');
      await sleep(400);
      const checked = await page.$$eval('[data-gym-menu] [aria-checked="true"]', (els) => els.map((e) => e.getAttribute('data-menu-row')));
      check('on: reopened, Memorial City is the checked gym', checked.join() === 'memorial', checked.join());
      await page.locator('[data-gym-menu] [data-menu-row="about"]').click();
      await settled();
      const st = await page.evaluate(() => ({ sheet: document.querySelector('[data-sheet]')?.getAttribute('data-sheet') ?? null, path: location.pathname, tabbar: document.querySelectorAll('nav[aria-label] a[href="/feed"], [data-tab-bar]').length }));
      check('on: About this gym opens the glass gym sheet over the map, no tab bar', st.sheet === 'gym' && st.tabbar === 0, JSON.stringify(st));
      await jpeg(page, `${SCRATCH}/menu-about.jpg`);
      await ctx.close();
    }
    {
      const { ctx, page } = await open('/?mapfirst=0', { mapFirst: false });
      const button = page.getByRole('button', { name: 'Gym: Silver Street, change' });
      await button.waitFor({ timeout: 20000 });
      await settled();
      await button.click();
      await page.waitForSelector('[data-gym-menu]');
      await sleep(500);
      const rows = await page.$$eval('[data-gym-menu] [data-menu-row]', (els) => els.map((e) => `${e.getAttribute('data-menu-row')}:${e.getAttribute('role')}:${e.getAttribute('aria-checked')}`));
      const group = await page.$eval('[data-gym-menu] [aria-label="Choose your gym"][role]', (e) => e.getAttribute('role'));
      check('off (?mapfirst=0): the old radio group, unchanged (radios, Silver Street checked, no About)', group === 'radiogroup' && rows.join(' ') === 'sst:radio:true memorial:radio:false', `${group}: ${rows.join(' ')}`);
      await jpeg(page, `${OUT}/review-gym-menu-switch-off.jpg`);
      await ctx.close();
    }
  },

  // The kit preview, walked as a climber would: every piece there, the sizes the kit says.
  kit: async () => {
    const { ctx, page } = await open('/lab/preview/kit', { mapFirst: false, touch: true });
    await page.waitForSelector('[data-sheet="kit"]', { timeout: 20000 });
    await page.evaluate(() => document.fonts.ready);
    await sleep(1200);
    const s = await page.evaluate(() => {
      const px = (el) => Math.round(el.getBoundingClientRect().height);
      const avatars = [...document.querySelectorAll('[data-avatar]')].map((a) => `${a.getAttribute('data-avatar')}:${px(a)}`);
      const fam = getComputedStyle(document.querySelector('[data-sheet="kit"] h2')).fontFamily;
      return { avatars, fam, sheetFill: getComputedStyle(document.querySelector('[data-sheet="kit"]')).backgroundColor, light: document.documentElement.dataset.theme ?? null };
    });
    check('kit: avatars are lg 44, md 36, sm 32', s.avatars.every((a) => ({ lg: ':44', md: ':36', sm: ':32' })[a.split(':')[0]] === `:${a.split(':')[1]}`), s.avatars.join(' '));
    check('kit: Bricolage on the title', /Bricolage/.test(s.fam), s.fam);
    // A touch drag up on the content at half: the sheet rises, then the chips and avatars come into view.
    await finger(page, [195, 780], [195, 180], { steps: 14, rest: 120 });
    await settled();
    const st = await page.evaluate(() => ({ detent: document.querySelector('[data-sheet="kit"]').getAttribute('data-detent'), scroll: Math.round(document.querySelector('[data-sheet="kit"] [data-sheet-body]').scrollTop) }));
    check('kit at half: a touch drag up raises it to full and scrolls on', st.detent === 'full' && st.scroll > 0, JSON.stringify(st));
    await page.screenshot({ path: `${SCRATCH}/kit-after-drag.png` });
    await ctx.close();
    // The round Layers button opens the choice-only menu (kind="radio", the map's layers pill's kind).
    {
      const { ctx, page } = await open('/lab/preview/kit', { mapFirst: false });
      await page.waitForSelector('[data-sheet="kit"]', { timeout: 20000 });
      await page.evaluate(() => document.fonts.ready);
      await sleep(1000);
      // The Glass wrapper: glass around a plain button, whose click stays the button's.
      const w = await page.$eval('[data-kit-glass="wrapped"]', (g) => ({ glass: g.classList.contains('vekt-glass'), button: g.querySelector('button')?.getAttribute('aria-label') ?? null }));
      await page.locator('[data-kit-glass="wrapped"] button').click();
      const tappedW = await page.$eval('[data-kit-preview]', (d) => d.getAttribute('data-kit-tapped'));
      check('kit: the Glass wrapper is glass around a real button, and a tap is the button\'s', w.glass && w.button === 'Notifications' && tappedW === 'wrapped', `${JSON.stringify(w)} tapped ${tappedW}`);
      await page.locator('[data-kit-button="round"]').click();
      await page.waitForSelector('[data-kit-menu="layers"]');
      await sleep(500);
      const rows = await page.$$eval('[data-kit-menu="layers"] [data-menu-row]', (els) => els.map((e) => `${e.getAttribute('data-menu-row')}:${e.getAttribute('role')}:${e.getAttribute('aria-checked')}`));
      check('kit: the round Layers button opens a choice-only menu (radio rows, Thermal checked)', rows.join(' ') === 'thermal:radio:true mine:radio:false', rows.join(' '));
      await jpeg(page, `${OUT}/review-kit-layers-radio-menu.jpg`);
      await page.locator('[data-kit-menu="layers"] [data-menu-row="mine"]').click();
      await sleep(500);
      const picked = await page.evaluate(() => ({ menu: document.querySelectorAll('[data-kit-menu="layers"]').length, mine: document.querySelector('[data-row="layer-mine"]')?.outerHTML.match(/aria-(?:checked|pressed)="(\w+)"/)?.[1] ?? null }));
      check('kit: picking Mine closes the menu and checks the sheet\'s Mine row', picked.mine === 'true', JSON.stringify(picked));
      await ctx.close();
    }
  },

  // A host sheet (the climb sheet) closed by a hard pull down on its content at half: it goes down and away, and never
  // comes back up on the way (the refused-close spring back must not fire while the route is still changing).
  hostclose: async () => {
    const { ctx, page } = await open(`/climb/${CLIMB.id}`, { touch: true });
    await page.waitForSelector('[data-sheet="climb"]', { timeout: 20000 });
    await settled();
    const d0 = await page.$eval('[data-sheet="climb"]', (s) => s.getAttribute('data-detent'));
    await page.evaluate(() => {
      window.__tops = [];
      const t0 = performance.now();
      const tick = () => {
        const s = document.querySelector('[data-sheet="climb"]');
        window.__tops.push(s ? Math.round(s.getBoundingClientRect().top) : null);
        if (s && performance.now() - t0 < 2500) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await finger(page, [195, 520], [195, 830], { steps: 6, rest: 0 });
    await sleep(2000);
    const r = await page.evaluate(() => {
      const tops = window.__tops.filter((t) => t !== null);
      let low = -Infinity;
      let rise = 0;
      for (const t of tops) {
        low = Math.max(low, t);
        rise = Math.max(rise, low - t);
      }
      return { frames: window.__tops.length, first: tops[0], last: tops[tops.length - 1], rise, gone: window.__tops[window.__tops.length - 1] === null, path: location.pathname };
    });
    check(`host sheet (climb, ${d0}): a hard pull down closes it, and it never rises on the way out (spring overshoot under 12 px)`, r.gone && r.path === '/' && r.rise < 12, JSON.stringify(r));
    await ctx.close();
  },
};

try {
  for (const [name, run] of Object.entries(runs)) if (!want.length || want.includes(name)) await run();
} finally {
  await browser.close();
  console.log(checks.join('\n'));
  console.log(errors.length ? `console errors (${errors.length}):\n${[...new Set(errors)].join('\n')}` : 'no console errors');
}
