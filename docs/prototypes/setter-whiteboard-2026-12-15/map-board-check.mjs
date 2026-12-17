// The setting day on the map board, end to end against the stateful mock (map-board-mock.mjs; every unanswered write is
// aborted, so nothing leaves the page). Runs at 390x844 (real touch for hold and drag) and 1440x900 (mouse).
//   1 start the day (PUT the plan before the strip; a failed strip leaves the tile shut)   2 take a section: "You", panel
//   3 grade then colour, selection moves on   4 finished: dim until a colour, then done   5 hold and drag swaps
//   grade, colour and finished   6 a quick drag pans the map and swaps nothing   7 chips show text, none overlap
//   8 give back: "Open" again; a section with a finished boulder is kept, also when another setter finished it unseen
//   9 publish in the wall colour, pin "up"; a boulder on the up wall opens no panel   10 no help text   11 no console errors
//   12 one chip style: every chip a pill (no dashed box, no small square, no faded chip of another wall), chips only on
//   today's walls, the rest of the gym dim, and the panel offers Silver Street's eight colours
// plus: hold in place swaps nothing; ungraded chips, empty spots and open sections don't lift; a plain tap opens the panel;
// another date's empty day offers Plan this day, never Start the day.
// The mock's day is the setter mock's TODAY, which its /due also answers as the gym's today.
// Screenshots go to OUT (default: this folder's check/, day-phone-* and day-desktop-*).
// Run: node docs/prototypes/setter-whiteboard-2026-12-15/map-board-check.mjs  (needs the app on BASE, default :5187)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { SST_COLORS, TODAY, boardState, installMapBoardApi } from './map-board-mock.mjs';

const HERE = new URL('.', import.meta.url).pathname;
const pw = createRequire(`${HERE}../../../package.json`)('playwright');
const BASE = process.env.BASE ?? 'http://localhost:5187';
const OUT = process.env.OUT ?? `${HERE}check`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const W = 'sst-w4498'; // Zone 11: Leah holds section 0, sections 1 and 2 are open
const TODAYS = ['sst-w4493', 'sst-w4494', 'sst-w4495', 'sst-w4496', 'sst-w4498']; // Zone 7 to 11
const [Z9, Z10] = ['sst-w4495', 'sst-w4496'];
const browser = await pw.chromium.launch();

/** Every boulder of the wall placed, held by me, finished (a wall at 3:30 p.m.). */
function finishAll(state, id) {
  const z = state.zones.find((x) => x.id === id);
  z.stretches.forEach((s) => (s.staffId = 'st-me'));
  z.climbs.forEach((c, i) => Object.assign(c, { claimedBy: 'st-me', stretch: Math.floor(i / 4), pos: i % 4, setterIds: ['st-me'], status: 5 }));
  return z;
}

/** One page on a fresh mock state at `url`; `seed(state)` shapes the day first. */
async function open(name, viewport, touch, { seed, path = `/setter/sst/day/${TODAY}`, ready = '[data-map-board]' } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The browser logs the expected 409 / 500 answers of the refusals these checks provoke; the app itself is what counts.
  page.on('console', (m) => m.type() === 'error' && !/status of (404|409|500)/.test(m.text()) && errors.push(m.text()));
  const io = { missed: [], log: [], aborted: [] };
  const state = boardState();
  seed?.(state);
  await installMapBoardApi(page, state, io);
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  const load = async () => {
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector(ready, { timeout: 30000 });
    await sleep(1500);
  };
  await load();
  const t = {
    page, io, state, errors, load, close: () => ctx.close(),
    shot: async (n, file = `day-${name}-${n}.jpg`) => {
      await sleep(450);
      await page.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 84 });
    },
    /** Every chip drawn: its wall, and whether it is anything but a pill (a dashed edge, a square corner, faded). */
    chipLooks: () =>
      page.locator('[data-spot]').evaluateAll((els) =>
        els.map((e) => {
          const cs = getComputedStyle(e);
          return { wall: e.getAttribute('data-chip-wall'), k: e.getAttribute('data-spot'), h: e.offsetHeight, dashed: cs.borderStyle.includes('dashed') || cs.outlineStyle === 'dashed', radius: parseFloat(cs.borderTopLeftRadius), faded: Number(cs.opacity) < 1 };
        }),
      ),
    chip: (k) => page.locator(`[data-spot="${k}"]`),
    centre: async (k) => {
      const r = await page.locator(`[data-spot="${k}"]`).boundingBox();
      return [r.x + r.width / 2, r.y + r.height / 2];
    },
    face: async (k) => {
      const l = page.locator(`[data-spot="${k}"]`);
      return `${await l.getAttribute('data-spot-grade')}/${await l.getAttribute('data-spot-colour')}/${(await l.getAttribute('data-spot-done')) != null ? 'done' : 'open'}`;
    },
    swaps: () => io.log.filter((w) => w.endsWith('/climbs/swap')).length,
    panel: () => page.locator('[data-grade-panel]').getAttribute('data-grade-panel').catch(() => null),
    openWall: async (id) => {
      await page.locator(`[data-setter-label="${id}"]`).click();
      await sleep(1400);
    },
    // One finger (CDP touch) or the mouse.
    down: async ([x, y]) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }) : (await page.mouse.move(x, y), page.mouse.down())),
    move: async ([x, y]) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }) : page.mouse.move(x, y)),
    up: async () => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up()),
    glide: async (from, to, n, ms) => {
      for (let i = 1; i <= n; i++) {
        await t.move([from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n]);
        await sleep(ms);
      }
    },
    /** Visible text nodes that carry help wording (aria labels are attributes, so they never show up here). */
    helpText: () =>
      page.evaluate(() => {
        const bad = /Tap |yours|Swapped|finished/;
        const out = [];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode()); ) {
          const el = n.parentElement;
          if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          if (bad.test(n.textContent)) out.push(n.textContent.trim());
        }
        return out;
      }),
    pins: () => page.locator('[data-pin]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-pin')}:${e.textContent}`)),
    sections: () => page.locator('[data-section]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-section')}:${e.textContent}`).join(' ')),
  };
  return t;
}

async function run(name, viewport, touch) {
  console.log(`\n${name} ${viewport.width}x${viewport.height}${touch ? ' (touch)' : ' (mouse)'}`);
  const expect = (ok, what) => (ok ? console.log(`  ok   ${what}`) : (failures.push(`${name}: ${what}`), console.log(`  FAIL ${what}`)));
  const allErrors = [];
  const noHelp = async (t, where) => {
    const bad = await t.helpText();
    expect(bad.length === 0, `10. no help text on screen: ${where}${bad.length ? ` (${bad.join(' | ')})` : ''}`);
  };

  // ---- 1. Start the day -------------------------------------------------------------------------------------------
  {
    const t = await open(name, viewport, touch, { seed: (s) => (s.started = false), path: `/setter/sst/day/${TODAY}?empty`, ready: '[data-start-tile]' });
    const { page, io } = t;
    const tile = page.locator('[data-start-tile]');
    const before = (await tile.textContent()).trim();
    await t.shot('1-start');
    await page.locator('[data-age-weeks]').first().click();
    await sleep(500);
    const off = (await tile.textContent()).trim();
    expect(before !== off && /^Start the day · 7 walls/.test(off), `1. a tap on a lit wall puts it out ("${before}" -> "${off}")`);
    await tile.click();
    await page.waitForSelector('[data-map-board]', { timeout: 15000 });
    const put = io.log.findIndex((w) => w === `PUT /gyms/sst/day/${TODAY}`);
    const strip = io.log.findIndex((w) => w === 'POST /climbs/strip');
    expect(put >= 0 && strip > put, `1. Start the day saves the plan (PUT) before the strip (${io.log.join(' | ')})`);
    allErrors.push(...t.errors);
    await t.close();
  }
  {
    // The strip fails after the plan is saved: the tile stays shut, a second press writes nothing.
    const t = await open(name, viewport, touch, { seed: (s) => ((s.started = false), (s.failStrip = true)), path: `/setter/sst/day/${TODAY}?empty`, ready: '[data-start-tile]' });
    const { page, io } = t;
    const tile = page.locator('[data-start-tile]');
    await tile.click();
    await sleep(1500);
    const puts = () => io.log.filter((w) => w === `PUT /gyms/sst/day/${TODAY}`).length;
    expect(puts() === 1 && io.log.includes('POST /climbs/strip') && (await tile.count()) === 1 && (await tile.isDisabled()), '1. after a failed strip the Start tile stays disabled');
    await tile.click({ force: true }).catch(() => {});
    await sleep(500);
    expect(puts() === 1, '1. and pressing it again writes no second plan');
    allErrors.push(...t.errors);
    await t.close();
  }

  {
    // Start the day strips live walls at once: an empty day on any other date keeps the Plan this day link.
    const other = new Date(Date.parse(`${TODAY}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const t = await open(name, viewport, touch, { seed: (s) => (s.started = false), path: `/setter/sst/day/${other}`, ready: 'a[href*="/plan"]' });
    const { page, io } = t;
    expect((await page.locator('[data-start-tile]').count()) === 0 && (await page.getByText('Plan this day').count()) === 1 && io.log.length === 0, `1. ${other} (not the gym's today): Plan this day, no Start tile, nothing written`);
    allErrors.push(...t.errors);
    await t.close();
  }

  // ---- 2 to 7. Zone 11: take, paint, finish, quick drag, hold in place, hold and drag --------------------------------
  {
    const t = await open(name, viewport, touch);
    const { page, io, state } = t;
    const [A, B, C] = [0, 1, 2].map((p) => `${W}|1|${p}`);
    const srv = (s, p) => state.zones.find((z) => z.id === W).climbs.find((c) => c.stretch === s && c.pos === p);

    const gym = await t.pins();
    expect(gym.length >= 4 && (await page.locator('[data-day-head]').innerText()).trim().length > 0, `gym view: a header and a pin beside each wall (${gym.join(' ')})`);
    await noHelp(t, 'gym view');
    const boxes = await page.evaluate(() => {
      const r = (e) => { const x = e.getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom }; };
      return { head: r(document.querySelector('[data-day-head]')), pins: [...document.querySelectorAll('[data-pin]')].map((e) => ({ id: e.closest('[data-setter-label]')?.getAttribute('data-setter-label'), box: r(e) })) };
    });
    const hit = (a, c) => a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
    const overlaps = [];
    boxes.pins.forEach((p, i) => {
      if (hit(p.box, boxes.head)) overlaps.push(`${p.id}~header`);
      boxes.pins.slice(i + 1).forEach((q) => hit(p.box, q.box) && overlaps.push(`${p.id}~${q.id}`));
    });
    expect(boxes.pins.length >= 4 && overlaps.length === 0, `gym view: ${boxes.pins.length} pins, none overlaps the header or another pin (${overlaps.join(', ') || 'none'})`);
    const gymChips = await t.chipLooks();
    expect(gymChips.every((c) => TODAYS.includes(c.wall)), `12. gym view: chips only on today's walls (${gymChips.length} chips, on ${[...new Set(gymChips.map((c) => c.wall))].join(' ') || 'no wall'})`);
    const lit = await page.evaluate(() => ({ screen: document.querySelectorAll('[data-lit-screen] polygon').length, opacity: Number(document.querySelector('[data-lit-screen]')?.getAttribute('fill-opacity')), ringed: [...new Set([...document.querySelectorAll('[data-ringed]')].map((e) => e.getAttribute('data-ringed')))] }));
    expect(lit.screen > 0 && lit.opacity >= 0.75 && lit.ringed.length === TODAYS.length && lit.ringed.every((id) => TODAYS.includes(id)), `12. gym view: today's ${lit.ringed.length} walls lit, the rest of the gym under a dark screen (${lit.screen} faces at ${lit.opacity})`);
    if (name === 'phone') await t.shot('', 'simple-phone-gym.jpg');
    await t.openWall(W);
    expect((await t.sections()).includes('open:Open'), `Zone 11 open: sections ${await t.sections()}`);

    // 2. Take the open section.
    await page.locator('[data-section="open"]').first().click();
    await page.waitForSelector('[data-grade-panel]');
    await sleep(500);
    expect((await page.locator('[data-section="you"]').first().textContent()).trim() === 'You' && (await t.panel()) === A, `2. take a section: the label reads "You" and the panel opens on ${A}`);
    expect(io.log.includes(`POST /sets/mb-set-${W}/stretches/1/claim`), '2. the take is one stretch claim');
    const tray = await page.locator('[data-colour]').evaluateAll((els) => els.map((e) => e.getAttribute('data-colour')));
    const sst = SST_COLORS.map((c) => c.name);
    expect(tray.length === 8 && [...tray].sort().join() === [...sst].sort().join(), `12. the panel offers Silver Street's eight colours (${tray.join(' ')})`);
    await t.shot('2-taken');
    await noHelp(t, 'a section taken, panel open');

    // 4 (first half). Finished is dim until there is a colour.
    const fin = page.locator('[data-finished]');
    await page.locator('[data-g="5"]').click();
    await sleep(300);
    expect((await fin.getAttribute('aria-disabled')) === 'true', '4. finished is dim with a grade and no colour yet');
    // 3. Grade then colour: the spot has them, and the selection moves on.
    await page.locator('[data-colour="Blue"]').click();
    await page.waitForSelector(`[data-spot="${A}"][data-spot-grade="5"][data-spot-colour="Blue"]`);
    await sleep(900);
    expect((await t.face(A)) === '5/Blue/open' && (await t.panel()) === B, `3. grade then colour: ${A} reads ${await t.face(A)}, the panel moves on to ${await t.panel()}`);
    expect(io.log.some((w) => w.endsWith('/take')) && io.log.some((w) => w.endsWith('/pair')), '3. the colour takes the slot and pairs it, in that order');
    await t.shot('3-grade-colour');
    await page.locator('[data-g="2"]').click();
    await page.locator('[data-colour="Red"]').click();
    await page.waitForSelector(`[data-spot="${B}"][data-spot-grade="2"][data-spot-colour="Red"]`);
    await sleep(900);
    await page.locator('[data-g="7"]').click();
    await page.locator('[data-colour="Green"]').click();
    await page.waitForSelector(`[data-spot="${C}"][data-spot-grade="7"][data-spot-colour="Green"]`);
    await sleep(900);

    // 4. Finished: tap A to open it, then Finished.
    await t.chip(A).click({ force: true });
    await sleep(500);
    expect((await t.panel()) === A && (await fin.getAttribute('aria-disabled')) !== 'true', '4. with a grade and colour the Finished button is live');
    await fin.click();
    await page.waitForSelector(`[data-spot="${A}"][data-spot-done]`);
    await sleep(900);
    expect((await t.face(A)) === '5/Blue/done' && srv(1, 0).status === 5 && io.log.some((w) => w.endsWith('/finished')), '4. Finished: the spot shows its tick and the server has it finished');
    await t.shot('4-finished');

    // Give back with a finished boulder in it: refused, it shakes, nothing is written.
    const writes = io.log.length;
    await page.locator('[data-section="you"]').first().click();
    await sleep(100);
    expect((await page.locator('[data-section="you"]').first().evaluate((e) => e.className.includes('vekt-shake'))) && io.log.length === writes, '8. a section with a finished boulder is not given back (it shakes, nothing is written)');
    await sleep(600);

    // 7. Every graded chip shows text and no two overlap (nothing selected now).
    if (await t.panel()) await t.chip(await t.panel()).click({ force: true });
    await sleep(500);
    const chips = await page.locator(`[data-chip-wall="${W}"][data-spot-grade]`).evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { k: e.getAttribute('data-spot'), text: e.textContent.trim(), l: r.left, t: r.top, r: r.right, b: r.bottom };
      }),
    );
    const blank = chips.filter((c) => !c.text);
    const hits = [];
    chips.forEach((a, i) => chips.slice(i + 1).forEach((b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5 && hits.push(`${a.k}~${b.k}`)));
    expect(chips.length >= 7 && blank.length === 0 && hits.length === 0, `7. ${chips.length} graded chips on Zone 11, text on every one (blank: ${blank.map((c) => c.k).join(',') || 'none'}), overlaps: ${hits.join(', ') || 'none'}`);
    const looks = await t.chipLooks();
    const odd = looks.filter((c) => c.wall !== W || c.dashed || c.faded || c.radius < Math.round(c.h * 0.35) - 0.5 || c.h < 15);
    expect(looks.length === 12 && odd.length === 0, `12. Zone 11 open: its 12 places all drawn, each a pill at least 15 px high, no dash, nothing faded, no chip of another wall (odd: ${odd.map((c) => `${c.k} h${c.h} r${c.radius}${c.dashed ? ' dashed' : ''}${c.faded ? ' faded' : ''}`).join(', ') || 'none'})`);
    if (name === 'phone') await t.shot('', 'simple-phone-wall.jpg');
    await noHelp(t, 'Zone 11 with painted and finished boulders');

    // A plain tap still opens the panel (a second one closes it).
    const c0 = await t.centre(C);
    await t.down(c0);
    await sleep(60);
    await t.up();
    await sleep(500);
    expect((await t.panel()) === C, 'a plain tap on a boulder opens its panel');
    await t.down(c0);
    await sleep(60);
    await t.up();
    await sleep(500);
    expect((await page.locator('[data-grade-panel]').count()) === 0, 'and a second tap closes it');

    // 6. A quick drag that starts on a boulder pans the map: the whole drawing moves, nothing lifts or swaps.
    const [ca, cb] = [await t.centre(A), await t.centre(C)];
    await t.down(cb);
    await t.glide(cb, [cb[0] - 40, cb[1] + 10], 5, 20);
    await sleep(450);
    const liftedWhilePanning = await page.locator('[data-lifted]').count();
    await t.up();
    await sleep(700);
    const [ca2, cb2] = [await t.centre(A), await t.centre(C)];
    const [dA, dC] = [Math.hypot(ca2[0] - ca[0], ca2[1] - ca[1]), Math.hypot(cb2[0] - cb[0], cb2[1] - cb[1])];
    expect(dA > 30 && dC > 30 && Math.abs(dA - dC) < 3 && liftedWhilePanning === 0 && t.swaps() === 0 && (await page.locator('[data-grade-panel]').count()) === 0, `6. a quick drag pans the map (two boulders both moved ${Math.round(dA)} and ${Math.round(dC)} px), lifts nothing, opens no panel, sends no swap (${t.swaps()})`);

    // Hold 400 ms and let go in place: it lifts, no ring on a neighbour, goes back, no swap, no panel.
    const h0 = await t.centre(A);
    await t.down(h0);
    await sleep(400);
    const lifted = (await t.chip(A).getAttribute('data-lifted')) != null;
    const rings = await page.locator('[data-lift-over]').count();
    await t.up();
    await sleep(700);
    const h1 = await t.centre(A);
    const off = Math.hypot(h1[0] - h0[0], h1[1] - h0[1]);
    expect(lifted && rings === 0 && t.swaps() === 0 && off < 1 && (await page.locator('[data-grade-panel]').count()) === 0, `held 400 ms and let go in place: lifted, no ring, no swap request, back in place (off by ${off.toFixed(1)} px), no panel`);

    // 5. Hold A (V5 blue, finished), drag onto B (V2 red), let go: grade, colour and finished trade in one write.
    const [qa, qb] = [await t.centre(A), await t.centre(B)];
    await t.down(qa);
    await sleep(400);
    await t.glide(qa, qb, 6, 20);
    await sleep(150);
    const overRing = await t.chip(B).evaluate((e) => `${getComputedStyle(e).outlineStyle} ${getComputedStyle(e).outlineWidth}`);
    expect((await t.chip(B).getAttribute('data-lift-over')) != null && overRing === 'solid 2px', `5. the boulder under the lifted one shows the ring (${overRing})`);
    await t.shot('5-lifted');
    await t.up();
    await sleep(2000);
    expect(t.swaps() === 1 && (await t.face(A)) === '2/Red/open' && (await t.face(B)) === '5/Blue/done', `5. hold and drag: one swap write; ${A} ${await t.face(A)}, ${B} ${await t.face(B)}`);
    const [sa, sb] = [srv(1, 0), srv(1, 1)];
    expect(sa.grade === 2 && sb.grade === 5 && sa.status === 1 && sb.status === 5, `5. the server traded grade, colour and finished (V${sa.grade} status ${sa.status} / V${sb.grade} status ${sb.status})`);
    expect((await page.locator('[data-grade-panel]').count()) === 0, '5. the drop opens no panel');
    await noHelp(t, 'after a swap');
    allErrors.push(...t.errors);
    await t.close();
  }

  // ---- Limits: what doesn't lift on a 400 ms hold ------------------------------------------------------------------
  {
    const t = await open(name, viewport, touch, {
      seed: (s) => {
        const z = s.zones.find((x) => x.id === W);
        z.climbs.find((c) => c.stretch === 0 && c.pos === 3).grade = null; // Leah's last boulder: no grade yet
        z.stretches[1].staffId = 'st-me'; // my section, nothing in it yet
      },
    });
    const { page } = t;
    await t.openWall(W);
    const holdOn = async (k) => {
      const c = await t.centre(k);
      await t.down(c);
      await sleep(400);
      const up = await page.locator('[data-lifted]').count();
      await t.up();
      await sleep(500);
      return up;
    };
    expect((await holdOn(`${W}|0|0`)) === 1, 'control: a graded boulder does lift on a 400 ms hold');
    await page.reload();
    await page.waitForSelector('[data-map-board]');
    await sleep(1500);
    await t.openWall(W);
    const ungraded = `${W}|0|3`;
    expect((await t.chip(ungraded).getAttribute('data-spot-grade')) == null, 'the ungraded boulder shows no grade');
    expect((await holdOn(ungraded)) === 0, 'an ungraded boulder does not lift');
    const empty = await page.locator(`[data-spot="${W}|1|0"]`).count();
    expect(empty === 1 && (await holdOn(`${W}|1|0`)) === 0, 'an empty spot does not lift');
    await page.reload();
    await page.waitForSelector('[data-map-board]');
    await sleep(1500);
    await t.openWall(W);
    const openSpot = page.locator(`[data-chip-wall="${W}"][data-section-open]`).first();
    const openKey = await openSpot.getAttribute('data-spot');
    expect((await holdOn(openKey)) === 0, `a spot in an open (untaken) section does not lift (${openKey})`);
    expect(t.swaps() === 0, 'none of the holds sent a swap');
    allErrors.push(...t.errors);
    await t.close();
  }

  // ---- 8. Give back --------------------------------------------------------------------------------------------------
  {
    const t = await open(name, viewport, touch);
    const { page, io } = t;
    await t.openWall(Z9);
    const before = await t.sections();
    await page.locator('[data-section="open"]').first().click();
    await sleep(1200);
    expect((await page.locator('[data-section="you"]').count()) === 1, `8. Zone 9: took the open section (${await t.sections()})`);
    await page.locator('[data-section="you"]').first().click();
    await sleep(1200);
    expect((await t.sections()) === before && io.log.some((w) => w.endsWith('/release')), `8. "You" gives it back: "Open" again (${await t.sections()})`);
    allErrors.push(...t.errors);
    await t.close();
  }
  {
    // Another setter finished a boulder in your section, and this board hasn't read it yet: "You" sends the release with
    // unlessFinished, the server keeps the section (409), the label shakes and the boulder stays finished.
    const t = await open(name, viewport, touch);
    const { page, io, state } = t;
    await t.openWall(Z9);
    await page.locator('[data-section="open"]').first().click();
    await sleep(1200);
    const z9 = state.zones.find((z) => z.id === Z9);
    const mineN = z9.stretches.find((s) => s.staffId === 'st-me').n;
    const slot = z9.climbs.find((c) => c.stretch == null);
    Object.assign(slot, { claimedBy: 'st-me', stretch: mineN, pos: 0, setterIds: ['st-me'], status: 5, version: slot.version + 1 });
    const releases = () => io.log.filter((w) => w.endsWith(`/stretches/${mineN}/release`)).length;
    await page.locator('[data-section="you"]').first().click();
    await sleep(150);
    const shook = await page.locator('[data-section="you"]').first().evaluate((e) => e.className.includes('vekt-shake')).catch(() => false);
    await sleep(1200);
    expect(releases() === 1 && z9.stretches.find((s) => s.n === mineN).staffId === 'st-me' && slot.status === 5 && slot.stretch === mineN, `8. a boulder finished by someone else meanwhile: the release is refused, the section and its finished boulder are kept (releases sent: ${releases()})`);
    expect(shook && (await page.locator('[data-section="you"]').count()) === 1 && (await page.locator(`[data-spot="${Z9}|${mineN}|0"][data-spot-done]`).count()) === 1, `8. its "You" label shook and stays, and the re-read shows the finished boulder`);
    await noHelp(t, 'after a refused give-back');
    allErrors.push(...t.errors);
    await t.close();
  }

  // ---- 9. Publish ----------------------------------------------------------------------------------------------------
  {
    const t = await open(name, viewport, touch, {
      seed: (s) => {
        finishAll(s, Z10);
        const z9 = finishAll(s, Z9);
        // Another setter un-finishes a boulder on Zone 9 just as its publish is sent.
        s.onPublish = (z) => z.id === Z9 && z9.climbs[5].status === 5 && Object.assign(z9.climbs[5], { status: 1, version: z9.climbs[5].version + 1 });
      },
    });
    const { page, io, state } = t;
    const tile = page.locator('[data-publish-tile]');
    expect((await tile.count()) === 0, '9. no publish tile on the gym view');
    await t.openWall(Z10);
    expect((await tile.count()) === 1 && (await tile.innerText()).trim() === 'Publish Zone 10 · 12', `9. a finished wall shows its tile ("${(await tile.innerText()).trim()}")`);
    const tileBg = await tile.evaluate((e) => getComputedStyle(e).backgroundColor);
    // The wall's own colour, from the app's zone mapping (the same fillFor the tile and the pin use), as the browser prints it.
    const wallRgb = await page.evaluate(async () => {
      const { fillFor, KIT_ACCENT } = await import('/src/climbsheet/zoneTint.ts');
      const c = document.createElement('i');
      const out = {};
      for (const [k, v] of [['wall', fillFor('sst', 'Zone 10')], ['kit', KIT_ACCENT]]) {
        c.style.color = v;
        document.body.append(c);
        out[k] = getComputedStyle(c).color.replace('rgb(', 'rgb(');
        c.remove();
      }
      return out;
    });
    const asBg = (rgb) => rgb.replace(/^rgb\((.*)\)$/, 'rgb($1)');
    expect(tileBg === asBg(wallRgb.wall) && wallRgb.wall !== wallRgb.kit, `9. the tile's background is Zone 10's own colour (${tileBg}, expected ${wallRgb.wall}, not the kit default ${wallRgb.kit})`);
    await t.shot('6-ready');
    await noHelp(t, 'the publish tile');
    const first = page.locator(`[data-chip-wall="${Z10}"]`).first();
    await first.click({ force: true });
    await sleep(500);
    expect((await page.locator('[data-grade-panel]').count()) === 1 && (await tile.count()) === 0, '9. a boulder selected: the tile steps aside');
    await first.click({ force: true });
    await sleep(500);
    expect((await tile.count()) === 1, '9. deselected: the tile is back');
    await tile.click();
    await sleep(1800);
    expect(io.log.includes(`POST /sets/mb-set-${Z10}/publish`) && state.up.has(Z10), '9. one publish write for that wall, and it is up on the server');
    const pins = await t.pins();
    const upPin = await page.locator('[data-pin="up"]').first().evaluate((e) => ({ text: e.textContent, bg: getComputedStyle(e).backgroundColor }));
    expect((await tile.count()) === 0 && upPin.text.trim() === 'up' && pins.includes('up:up') && upPin.bg === asBg(wallRgb.wall), `9. back on the gym view the pin reads "${upPin.text.trim()}" and is filled in Zone 10's colour (${upPin.bg})`);
    await t.shot('7-published');
    await noHelp(t, 'after publish');
    // The up wall: opened by its name it has nothing selected; a tap on its boulder opens no panel and writes nothing.
    const writes = io.log.length;
    await t.openWall(Z10);
    const firstPanel = await page.locator('[data-grade-panel]').count();
    const opened = (await page.locator('[data-day-head]').count()) === 0; // the tap did open the wall (the gym header goes)
    await page.locator(`[data-chip-wall="${Z10}"]`).nth(1).click({ force: true });
    await sleep(600);
    expect(opened && firstPanel === 0 && (await page.locator('[data-grade-panel]').count()) === 0 && (await page.locator('[data-spot-selected]').count()) === 0 && io.log.length === writes, `9. the up wall: a tap on its boulder opens the wall (${opened}) but no grade panel, and writes nothing (writes ${io.log.length - writes})`);
    await page.locator(`[data-chip-wall="${Z10}"]`).nth(1).click({ force: true });
    await sleep(300);
    const shaking = await page.locator('.vekt-shake').count();
    expect(shaking === 0, '9. nothing shakes on the up wall');
    // back to the gym view (the mock keeps Zone 10 up)
    await t.load();
    // The second wall is refused: not_ready, the tile goes after the re-read, no words.
    await t.openWall(Z9);
    expect((await tile.count()) === 1, '9. Zone 9: its tile shows');
    await tile.click();
    await sleep(1800);
    expect(io.log.filter((w) => w.endsWith('/publish')).length === 2 && !state.up.has(Z9) && (await tile.count()) === 0, '9. a boulder un-finished meanwhile: the publish is refused and the tile is gone after the re-read');
    await noHelp(t, 'after a refused publish');
    const refusal = await page.evaluate(() => {
      const out = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode()); ) {
        const el = n.parentElement;
        if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
        const cs = getComputedStyle(el);
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && /not ready|refused|error|try again/i.test(n.textContent)) out.push(n.textContent.trim());
      }
      return out;
    });
    expect(refusal.length === 0, `9. no words about the refusal on the page${refusal.length ? ` (${refusal.join(' | ')})` : ''}`);
    allErrors.push(...t.errors);
    await t.close();
  }

  expect(allErrors.length === 0, `11. no console errors (${allErrors.slice(0, 3).join(' | ')})`);
}

await run('phone', { width: 390, height: 844 }, true);
await run('desktop', { width: 1440, height: 900 }, false);
await browser.close();
console.log(failures.length ? `\n${failures.length} failed:\n${failures.map((f) => `  ${f}`).join('\n')}` : '\nall passed');
process.exit(failures.length ? 1 : 0);
