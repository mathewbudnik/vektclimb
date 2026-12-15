// The wave-2 contracts (swarm wave2.md "Contracts between wave-2 agents") checked in the integrated build, the way a
// climber reaches each one, plus kit2's sheet content gestures with real touches (CDP touch events on a touch phone) and
// the wheel. Chromium, 390x844 at DPR 2, map-first on, the API mocked (w2-all-mock.mjs). Prints one line per check.
//   node w2-all-contracts.mjs [contracts|gestures]      needs a server of this worktree on PORT (5320)
import { COMP, GPU_ARGS, mapReady, open, others, pw, roomyMark, sleep, zoomIn } from './w2-all-mock.mjs';

const ONLY = process.argv[2];
const errors = [];
const lines = [];
const check = (name, ok, got) => lines.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${typeof got === 'string' ? got : JSON.stringify(got)})`}`);
const b = await pw.chromium.launch({ args: GPU_ARGS });
const where = (page) => page.evaluate(() => ({ path: location.pathname, search: location.search, hash: location.hash }));
const sheetOf = (page, name) => page.evaluate((n) => {
  const s = document.querySelector(`[data-sheet="${n}"]`);
  return s ? { detent: s.getAttribute('data-detent'), title: s.querySelector('[data-sheet-handle] h2')?.textContent ?? null } : null;
}, name);

async function contracts() {
  // 1. /climb/<id>#rate: the climb sheet with Your take already pushed, at full; Back shows the climb.
  {
    const { ctx, page } = await open(b, `/climb/${COMP}#rate`, { errors, st: { sent: [COMP], ratings: { [COMP]: { mine: { stars: 3, gradeVote: 0 }, others: others(9) } } } });
    const ok = await page.waitForSelector('[data-sheet="climb"] [data-take="open"]', { timeout: 20000 }).then(() => true, () => false);
    await sleep(800);
    const s = await sheetOf(page, 'climb');
    check('1 /climb/<id>#rate opens Your take, at full', ok && s?.title === 'Your take' && s?.detent === 'full', s);
    await page.click('[data-sheet="climb"] [data-control="back"]');
    await sleep(900);
    const after = { ...(await sheetOf(page, 'climb')), climb: await page.locator('[data-sheet="climb"] [data-climb-sheet]').count(), ...(await where(page)) };
    check('1 Back from it shows the climb (half), the page does not come back', after.climb === 1 && after.detent === 'half', after);
    await ctx.close();
  }
  // 2. The LogBar's Add details, after a flick: /climb/<id>#rate, Your take.
  {
    const { ctx, page } = await open(b, '/', { errors });
    await mapReady(page);
    await zoomIn(page);
    const [m] = await roomyMark(page);
    await page.mouse.move(m.x, m.y);
    await page.mouse.down();
    await sleep(600);
    const at = await page.locator('[data-petal="send"] [data-petal-label]').boundingBox();
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 6 });
    await sleep(200);
    await page.mouse.up();
    await page.waitForSelector('[data-log-details]', { timeout: 5000 });
    await page.click('[data-log-details]');
    const take = await page.waitForSelector('[data-sheet="climb"] [data-take]', { timeout: 8000 }).then(() => true, () => false);
    await sleep(600);
    const w = await where(page);
    const state = await page.getAttribute('[data-sheet="climb"] [data-take]', 'data-take').catch(() => null);
    check('2 LogBar Add details goes to /climb/<id>#rate and Your take', take && /^\/climb\//.test(w.path) && w.hash === '#rate', { ...w, take: state, title: (await sheetOf(page, 'climb'))?.title });
    await sleep(6500); // past the bar's Undo window: the take page must not stay on "saving"
    check('2 Your take after the send is saved: open, not stuck saving', (await page.getAttribute('[data-sheet="climb"] [data-take]', 'data-take').catch(() => null)) === 'open', await page.getAttribute('[data-sheet="climb"] [data-take]', 'data-take').catch(() => null));
    await ctx.close();
  }
  // 3. /settings/delete: the Settings sheet on Delete account; Back goes to Settings.
  {
    const { ctx, page } = await open(b, '/settings/delete', { errors });
    const ok = await page.waitForSelector('[data-sheet="settings"]', { timeout: 15000 }).then(() => true, () => false);
    await sleep(1200);
    const s = await sheetOf(page, 'settings');
    const text = await page.locator('[data-sheet="settings"]').textContent().catch(() => '');
    check('3 /settings/delete opens the Settings sheet on Delete account', ok && /Delete account/.test(s?.title ?? '') && /30 days/.test(text ?? ''), { ...s, path: (await where(page)).path });
    const back = page.locator('[data-sheet="settings"] [data-control="back"]');
    if (await back.count()) {
      await back.click();
      await sleep(900);
      check('3 Back from Delete account: Settings', (await sheetOf(page, 'settings'))?.title === 'Settings', await sheetOf(page, 'settings'));
    } else check('3 Back from Delete account: Settings', false, 'no Back control');
    await ctx.close();
  }
  // 4. /profile and the dock's You: the same sheet (rows, numbers, helix).
  {
    const read = (page) => page.evaluate(() => {
      const s = document.querySelector('[data-sheet="profile"], [data-sheet="you"]');
      return s && { sheet: s.getAttribute('data-sheet'), detent: s.getAttribute('data-detent'), rows: [...s.querySelectorAll('[data-row]')].map((r) => r.getAttribute('data-row')).join(' '), stats: !!s.querySelector('[data-you-stats]'), helix: !!s.querySelector('[data-you-helix]'), name: s.querySelector('[data-sheet-handle] h2')?.textContent };
    });
    const p = await open(b, '/profile', { errors });
    await p.page.waitForSelector('[data-sheet] [data-you-stats]', { timeout: 15000 }).catch(() => {});
    await sleep(1000);
    const prof = await read(p.page);
    await p.ctx.close();
    const y = await open(b, '/', { errors });
    await mapReady(y.page);
    await y.page.click('[data-control="you"]');
    await y.page.waitForSelector('[data-sheet] [data-you-stats]', { timeout: 15000 }).catch(() => {});
    await sleep(1000);
    const you = await read(y.page);
    await y.ctx.close();
    check('4 /profile shows the You sheet (same rows, numbers and helix, same height)', prof && you && prof.rows === you.rows && prof.stats && prof.helix && prof.detent === you.detent && prof.name === you.name, { profile: prof, you });
  }
  // 5. /feed?view=crew and ?view=gym: the Feed sheet.
  for (const view of ['crew', 'gym']) {
    const { ctx, page } = await open(b, `/feed?view=${view}`, { errors });
    const ok = await page.waitForSelector('[data-sheet="feed"]', { timeout: 15000 }).then(() => true, () => false);
    await sleep(600);
    check(`5 /feed?view=${view} opens the Feed sheet`, ok, await where(page));
    await ctx.close();
  }
  // 6. /stack: the bare map, the address replaced.
  {
    const { ctx, page } = await open(b, '/stack', { errors });
    await mapReady(page);
    const w = await where(page);
    const sheets = await page.locator('[data-sheet]').count();
    check('6 /stack goes to the bare map', w.path === '/' && sheets === 0 && (await page.locator('[data-map-first-hud]').count()) === 1, { ...w, sheets });
    await ctx.close();
  }
  // 7. The gym sheet's wall row: the sheet closes and the camera glides to that wall.
  {
    const { ctx, page } = await open(b, '/gym/sst', { errors });
    const ok = await page.waitForSelector('[data-sheet="gym"] [data-row^="wall-"]', { timeout: 15000 }).then(() => true, () => false);
    await sleep(900);
    const row = page.locator('[data-sheet="gym"] [data-row^="wall-"]').first();
    const wallId = ((await row.getAttribute('data-row')) ?? '').replace(/^wall-/, '');
    const before = await page.evaluate((id) => { const r = document.querySelector(`[data-layer="base"] [data-walls] > [data-wall-id="${id}"]`)?.getBoundingClientRect(); return r && { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), w: Math.round(r.width) }; }, wallId);
    if (ok) await row.click();
    await sleep(1800);
    const after = await page.evaluate((id) => { const r = document.querySelector(`[data-layer="base"] [data-walls] > [data-wall-id="${id}"]`)?.getBoundingClientRect(); return r && { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), w: Math.round(r.width) }; }, wallId);
    const w = await where(page);
    const sheets = await page.locator('[data-sheet]').count();
    const centred = after && Math.abs(after.cx - 195) < 120 && after.w > (before?.w ?? 0);
    check('7 GymSheet wall row: the sheet closes and the map glides to the wall', ok && sheets === 0 && w.path === '/' && centred, { wallId, before, after, ...w, sheets });
    await ctx.close();
  }
  // 8. SafetyPage: its exports are unchanged (tsc); here, from the feed, Lena's session, More, Report: its form in the sheet.
  {
    const { ctx, page } = await open(b, '/feed', { errors });
    await page.waitForSelector('[data-sheet="feed"] [data-feed-post-id^="lena:"]', { timeout: 15000 });
    await sleep(900);
    let got = 'no session';
    await page.click('[data-sheet="feed"] [data-feed-post-id^="lena:"] button.vekt-glass-row');
    if (await page.waitForSelector('[data-sheet="feed"] [data-glass-session^="lena:"]', { timeout: 6000 }).then(() => true, () => false)) {
      await sleep(700);
      await page.click('[data-sheet="feed"] [data-control="more"]');
      await sleep(500);
      const report = page.getByRole('menuitem', { name: /^Report/ }).first();
      if (await report.count()) {
        await report.click();
        got = await page.waitForSelector('[data-sheet="feed"] [data-report-form]', { timeout: 5000 }).then(() => 'report form', () => 'no report form');
      } else got = 'no Report in More';
    }
    check('8 SafetyPage: feed, a session, More, Report opens the report form in the feed sheet', got === 'report form', `${got}; title ${(await sheetOf(page, 'feed'))?.title}`);
    await ctx.close();
  }
}

// ----- kit2's content gestures, with real touches -----
async function drag(cdp, x, y0, y1, { steps = 10, ms = 16, x1 = x } = {}) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0, id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + ((x1 - x) * i) / steps, y: y0 + ((y1 - y0) * i) / steps, id: 1 }] });
    await sleep(ms);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(1100);
}
const scrollerTop = (page, name) => page.evaluate((n) => { const s = document.querySelector(`[data-sheet="${n}"]`); const el = s?.querySelector('[data-sheet-body]'); return el ? Math.round(el.scrollTop) : null; }, name);
const bodyBox = (page, name) => page.locator(`[data-sheet="${name}"] [data-sheet-body]`).boundingBox();

async function gestures() {
  // Each check in a touch phone's context (hasTouch, isMobile), its touches sent through CDP as a phone's are.
  const run = async (name, url, fn, opts = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const { page } = await openIn(c, url, opts);
    const cdp = await c.newCDPSession(page);
    try {
      await fn(page, cdp);
    } catch (e) {
      check(`${name}: threw`, false, e.message.split('\n')[0]);
    }
    await c.close();
  };
  // The climb sheet (stops small, half, full; its content fits at full): a drag up on the content at half raises it to
  // full; a pull down on the content at full lowers it a stop at a time, and from small it closes.
  await run('climb sheet', `/climb/${COMP}`, async (page, cdp) => {
    await page.waitForSelector('[data-sheet="climb"] [data-climb-sheet]', { timeout: 15000 });
    await sleep(1200);
    const d0 = (await sheetOf(page, 'climb'))?.detent;
    let body = await bodyBox(page, 'climb');
    await drag(cdp, 200, body.y + 120, body.y - 200);
    const d1 = (await sheetOf(page, 'climb'))?.detent;
    check('G1 climb sheet at half: a drag up on its content raises it to full', d0 === 'half' && d1 === 'full', `${d0} -> ${d1}`);
    const seen = [];
    for (let i = 0; i < 3; i++) {
      body = await bodyBox(page, 'climb');
      if (!body) break;
      await drag(cdp, 200, Math.max(body.y + 10, 120), Math.min(body.y + 360, 842), { steps: 8 });
      seen.push((await sheetOf(page, 'climb'))?.detent ?? 'closed');
    }
    check('G2 pulls down on the content: full -> half -> small -> closed', seen.join(' ') === 'half small closed' && (await where(page)).path === '/', `${seen.join(' ')}, path ${(await where(page)).path}`);
  });
  await run('climb sheet wheel', `/climb/${COMP}`, async (page) => {
    await page.waitForSelector('[data-sheet="climb"] [data-climb-sheet]', { timeout: 15000 });
    await sleep(1200);
    const body = await bodyBox(page, 'climb');
    await page.mouse.move(200, body.y + 80);
    await page.mouse.wheel(0, 240);
    await sleep(900);
    check('G3 the wheel down on the content at half raises the sheet to full', (await sheetOf(page, 'climb'))?.detent === 'full', (await sheetOf(page, 'climb'))?.detent);
  });
  // climb2's Back restore under the kit's gestures: Rate this climb from half pushes Your take; Back gives the climb at half.
  await run('climb back restore', `/climb/${COMP}`, async (page) => {
    await page.waitForSelector('[data-sheet="climb"] [data-row="take"]', { timeout: 15000 });
    await sleep(1200);
    const d0 = (await sheetOf(page, 'climb'))?.detent;
    await page.click('[data-sheet="climb"] [data-row="take"]');
    await page.waitForSelector('[data-sheet="climb"] [data-take]', { timeout: 6000 });
    await sleep(900);
    const pushed = (await sheetOf(page, 'climb'))?.detent;
    await page.click('[data-sheet="climb"] [data-control="back"]');
    await sleep(1000);
    const back = (await sheetOf(page, 'climb'))?.detent;
    check('G4 Rate this climb from half: Your take; Back gives the climb at the height it had', d0 === back && (await page.locator('[data-sheet="climb"] [data-climb-sheet]').count()) === 1, `climb at ${d0}, Your take at ${pushed}, back at ${back}`);
  }, { st: { sent: [COMP] } });
  // The You sheet at full: a drag up over the helix scrolls the content; a pull down with the content scrolled scrolls
  // it back and leaves the sheet where it is.
  await run('you sheet', '/', async (page, cdp) => {
    await mapReady(page);
    await page.click('[data-control="you"]');
    await page.waitForSelector('[data-sheet="you"] [data-you-helix]', { timeout: 15000 });
    await sleep(1500);
    await page.evaluate(() => document.querySelector('[data-you-helix]').scrollIntoView({ block: 'center' }));
    await sleep(400);
    const t0 = await scrollerTop(page, 'you');
    const h = await page.locator('[data-you-helix]').boundingBox();
    await drag(cdp, h.x + h.width / 2, h.y + h.height * 0.7, h.y + h.height * 0.2);
    const t1 = await scrollerTop(page, 'you');
    check('G5 the You sheet at full: a vertical drag over the helix scrolls the content', t1 > t0 && (await sheetOf(page, 'you'))?.detent === 'full', `scrollTop ${t0} -> ${t1}, detent ${(await sheetOf(page, 'you'))?.detent}`);
    await drag(cdp, 200, 300, 520);
    const t2 = await scrollerTop(page, 'you');
    check('G6 a pull down with the content scrolled scrolls it back, the sheet stays at full', t2 < t1 && (await sheetOf(page, 'you'))?.detent === 'full', `scrollTop ${t1} -> ${t2}, detent ${(await sheetOf(page, 'you'))?.detent}`);
  });
}

/** open() from the mock, in a given (touch) context. */
async function openIn(c, url, opts) {
  const o = await open({ newContext: async () => c }, url, { errors, ...opts });
  return { page: o.page };
}

try {
  if (!ONLY || ONLY === 'contracts') await contracts();
  if (!ONLY || ONLY === 'gestures') await gestures();
} finally {
  await b.close();
}
console.log(lines.join('\n'));
console.log(errors.length ? `console errors:\n${[...new Set(errors)].join('\n')}` : 'no console errors');
