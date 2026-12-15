// The account2 reviewer's own click-through (glass swarm wave 2). It reuses the builder's mocked API
// (w2-account2-capture.mjs's open()) and adds what that script does not check:
// - old chrome over the WHOLE document (not only what is on screen), Bricolage on every text, weight 700+ only on
//   titles, no inline svg that is not a Remix icon, nothing light under a light colour scheme;
// - the boxes of every poster control, for pixel sampling against the mock-up's glass pill (w2-account2-review.py);
// - real sign-in round trips: a sheet's Sign in, the emailed code, then back on that sheet (and a new account through
//   the profile step); onboarding's Close with ?next=; a bad ?next=;
// - with TRIAL=1 (a temporary merge with claude/glass-w2-shell2, never committed): /settings/delete and an inbox wall
//   item at their real addresses.
//   node w2-account2-review.mjs [names...]   PORT (5406), MAPFIRST=0 for the switch-off stills, OUT for the PNGs.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-account2';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5406';
const MAPFIRST = process.env.MAPFIRST !== '0';
const TRIAL = process.env.TRIAL === '1';
const OUT = process.env.OUT ?? `/private/tmp/claude-501/s/093841890009/scratchpad/w2-account2-review/png${MAPFIRST ? (TRIAL ? '-trial' : '') : '-off'}`;
fs.mkdirSync(OUT, { recursive: true });
const BASE = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const mem = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/memorial-gym.json`, 'utf8');
const SST = JSON.parse(sst);
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

// Switch off (before/after stills against the base): one fixed time, and on the pages that print a time the page's
// clock pinned to it, so the stills are the same pixels run to run.
const T = MAPFIRST ? Date.now() : Date.parse('2026-12-15T09:00:00Z');
const ME = {
  id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true },
  kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null }, ink: 'aqua', body: { heightCm: 178, reachCm: 183 },
  showName: true, privateAccount: false, push: { wallTaken: true, newSet: true, crewSend: true, league: true, bounties: true, comment: true, reply: true, respect: true, follow: true, friendGrade: true, quiet: true, devices: 1 },
};
const NEW = { ...ME, displayName: '', birthYear: null, profileComplete: false, termsAccepted: false };
const WALL = SST.walls[0];
const CLIMB = SST.climbs.find((c) => c.wallId === WALL.id && /^V\d+$/.test(c.grade ?? '')) ?? SST.climbs[0];
const person = (userId, name, ink) => ({ userId, name, ink, grade: 'V5', followable: true, following: true });
const INBOX = {
  unread: 3,
  items: [
    { id: 'c1', kind: 'comment', at: T - 6 * 60e3, title: 'Lena commented on your session', detail: 'That Pearl finish is so good. Heel hook?', href: '/session/u1%3Asst%3A2026-12-14' },
    { id: 'f1', kind: 'follow', at: T - 40 * 60e3, title: 'Sam followed you', detail: null, href: '/climber/u2' },
    { id: 'w1', kind: 'wall_taken', at: T - 2 * 3.6e6, title: `Ana took ${WALL.name}`, detail: '2 more sends take it back', href: `/?gym=sst&wall=${encodeURIComponent(WALL.id)}`, cta: 'Take it back' },
    { id: 's1', kind: 'new_set', at: T - 2 * 86.4e6, title: `New set on ${WALL.name}`, detail: '6 climbs, V1 to V7', href: `/?gym=sst&wall=${encodeURIComponent(WALL.id)}` },
    { id: 'p1', kind: 'reply', at: T - 3 * 86.4e6, title: `Jo also commented on ${CLIMB.grade} on ${WALL.name}`, detail: 'Left hand pinch, then trust the smear.', href: `/climb/${encodeURIComponent(CLIMB.id)}` },
  ],
};
const SESSION = {
  id: 'u1:sst:2026-12-14', person: person('u1', 'Mathew', 'aqua'), own: true, private: false, gym: 'sst', day: '2026-12-14', startAt: T - 5 * 3.6e6,
  minutes: 95, sends: 7, flashes: 2, hardest: 'V5', piecesTaken: [], pieceNames: [], climbs: [],
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 2 }, mine: [] },
  comments: [{ id: 'k1', author: person('u3', 'Lena', 'pink'), body: 'That Pearl finish is so good. Heel hook?', at: T - 6 * 60e3, own: false }],
};
const CLIMB_PAGE = {
  id: CLIMB.id, gymSlug: 'sst', wallId: CLIMB.wallId, wallName: WALL.name, grade: CLIMB.grade, gradeNumeric: CLIMB.gradeNumeric, kind: 'boulder', holdColor: CLIMB.holdColor, holdColor2: CLIMB.holdColor2,
  setDate: WALL.setStartedAt ?? null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 12, recentSenders: [], youSent: false, youProject: false, live: true,
  rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null }, crowdStars: { average: 4.2, count: 18 },
};
const CLIMB_COMMENTS = { items: [{ id: 'q1', author: person('u5', 'Jo', null), body: 'Left hand pinch, then trust the smear.', at: T - 3 * 86.4e6, own: false }], total: 1, nextCursor: null };
const REPORTS = {
  items: [
    { targetType: 'player', targetId: 'u9', label: 'Rude Name 42', held: true, reports: [{ reason: 'harassment', note: 'Name is an insult.', at: T - 3.6e6 }] },
    { targetType: 'clip', targetId: 'v1', label: 'Beta for the Arch V5', held: false, mediaUrl: '/api/clips/v1.mp4', reports: [{ reason: 'spam', note: null, at: T - 5 * 3.6e6 }] },
    { targetType: 'missing_climb', targetId: 'w1', label: 'The Arch, SST', held: false, reports: [{ reason: 'missing_climb', note: 'Purple V3 on the left is not in the app.', at: T - 7.2e6 }] },
  ],
};

const errors = [];
const checks = [];
const check = (name, ok, got) => {
  checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);
  if (!ok) errors.push(`${name}${got === undefined ? '' : ` (${got})`}`);
};
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const boxes = {};

let current = null;
async function open(url, { me = ME, inbox = INBOX, gym = 'sst', welcomed = true, setter = false, w = 390, h = 844, providers, scheme, pin = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1, ...(scheme ? { colorScheme: scheme } : {}) });
  // Only where the page prints a time (pages, inbox): a pinned Date.now() leaves the onboarding photo's cross-fade at a
  // different point each run.
  if (!MAPFIRST && pin) await ctx.clock.setFixedTime(T);
  const page = await ctx.newPage();
  current = { ctx, page };
  const posts = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript(
    ({ g, welcomed, mapFirst }) => {
      if (g) localStorage.setItem('vekt.gym', g);
      if (welcomed) localStorage.setItem('vekt.welcomed', '1');
      if (mapFirst) localStorage.setItem('vekt.mapfirst', '1');
      else localStorage.removeItem('vekt.mapfirst');
      localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    },
    { g: gym, welcomed, mapFirst: MAPFIRST },
  );
  const state = { me };
  await page.route('**/api/**', (r) => json(r, { error: 'not_found' }, 404));
  await page.route('**/api/gyms/sst', (r) => json(r, sst));
  await page.route('**/api/gyms/memorial', (r) => json(r, mem));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date().toISOString(), climbs: {} }));
  await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
  await page.route('**/api/me/projects', (r) => json(r, { open: [], sent: [], tries: 0 }));
  await page.route('**/api/me?gym=*', (r) => (state.me ? json(r, state.me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [], flashedIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route(/\/api\/me\/inbox(\?.*)?$/, (r) => (state.me ? json(r, inbox) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/inbox/seen', (r) => json(r, { ok: true }));
  await page.route('**/api/me/following', (r) => json(r, { people: [{ userId: 'u3', name: 'Lena' }] }));
  await page.route('**/api/blocks', (r) => json(r, { blocked: [{ userId: 'u7', displayName: 'Kai' }] }));
  await page.route('**/api/me/imports', (r) => json(r, { imports: [{ id: 'i1', at: T - 9 * 86.4e6, added: 42 }] }));
  await page.route('**/api/sessions/**', (r) => json(r, SESSION));
  await page.route(`**/api/climbs/${encodeURIComponent(CLIMB.id)}`, (r) => json(r, CLIMB_PAGE));
  await page.route(`**/api/climbs/${encodeURIComponent(CLIMB.id)}/comments*`, (r) => json(r, CLIMB_COMMENTS));
  await page.route('**/api/admin/reports', (r) => json(r, REPORTS));
  await page.route('**/api/admin/reports/resolve', (r) => (posts.push(['resolve', r.request().postDataJSON()]), json(r, { ok: true })));
  await page.route('**/api/auth/get-session', (r) => (state.me ? json(r, { session: { id: 's' }, user: { id: 'u1', email: 'climber@example.com', name: 'Mathew' } }) : json(r, null)));
  await page.route('**/api/auth/providers', (r) => json(r, providers ?? { google: false, magicLink: false, preview: false, apple: false, emailOtp: true, devSignIn: false }));
  await page.route('**/api/setter/me', (r) => (setter ? json(r, { email: 'climber@example.com', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] }) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/push/key', (r) => json(r, { publicKey: null }));
  await page.route('**/api/auth/email-otp/send-verification-otp', (r) => (posts.push(['send-code', r.request().postDataJSON()]), json(r, { success: true })));
  // The emailed code signs in as `state.after` (a finished account unless the flow says otherwise).
  await page.route('**/api/auth/sign-in/email-otp', (r) => (posts.push(['sign-in', r.request().postDataJSON()]), (state.me = state.after ?? ME), json(r, { token: 't', user: { id: 'u1' } })));
  await page.route('**/api/me/profile', (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    const body = r.request().postDataJSON();
    posts.push(['profile', body]);
    state.me = { ...ME, displayName: body.displayName, birthYear: body.birthYear };
    return json(r, { ok: true });
  });
  await page.route('**/api/me/terms', (r) => (posts.push(['terms', r.request().postDataJSON()]), (state.me = { ...state.me, termsAccepted: true }), json(r, { ok: true })));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.goto(`${BASE}${url}`);
  return { ctx, page, state, posts };
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const path = (page) => new URL(page.url()).pathname + new URL(page.url()).search;
const sheet = (page) => page.locator('[data-sheet]');

/**
 * Whole-document checks (switch on): the tab bar, the old Frame header, underlined text, vekt-cta, a lit purple fill
 * (computed), weight 700+ outside titles, a title that is not 800, a family other than Bricolage, and an inline svg that
 * is not a Remix icon (viewBox 0 0 24 24, one path, currentColor). `root` limits the text and svg checks (the map's own
 * drawing is the renderer's).
 */
async function scan(page, name, root = 'body') {
  if (!MAPFIRST) return;
  const found = await page.evaluate((rootSel) => {
    const out = [];
    const vis = (el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && el.getBoundingClientRect().width > 0;
    if ([...document.querySelectorAll('nav[aria-label="Main"], .vekt-shell-tabs')].some(vis)) out.push('tab bar');
    if ([...document.querySelectorAll('header')].some((h) => vis(h) && h.querySelector('h1') && parseFloat(getComputedStyle(h).borderBottomWidth) > 0)) out.push('old header');
    const rootEl = document.querySelector(rootSel) ?? document.body;
    for (const el of rootEl.querySelectorAll('*')) {
      if (!vis(el)) continue;
      const s = getComputedStyle(el);
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const t = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 36);
      if (s.textDecorationLine.includes('underline') && el.textContent.trim()) out.push(`underlined: "${t}"`);
      if (el.classList.contains('vekt-cta')) out.push(`vekt-cta: "${t}"`);
      if (text) {
        const fam = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
        if (!/^Bricolage Grotesque/.test(fam)) out.push(`family ${fam}: "${t}"`);
        const w = Number(s.fontWeight);
        const title = el.closest('h1, h2, [data-sheet-title], .type-title, .type-number');
        if (w >= 700 && !title) out.push(`weight ${w} off a title: "${t}"`);
        if (title && /type-title/.test(title.className) && w !== 800) out.push(`title weight ${w}: "${t}"`);
      }
      if (el.tagName.toLowerCase() === 'svg' && !el.closest('[data-layer], [data-map-region], canvas')) {
        const paths = el.querySelectorAll('path').length;
        if (el.getAttribute('viewBox') !== '0 0 24 24' || paths !== 1 || el.getAttribute('fill') !== 'currentColor') out.push(`svg not Remix (${el.getAttribute('viewBox')}, ${paths} paths)`);
      }
      if (el.matches('a, button')) {
        const m = s.backgroundColor.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/);
        if (m) {
          const [r, g, bl, a = 1] = m.slice(1).map((x) => (x === undefined ? 1 : Number(x)));
          const max = Math.max(r, g, bl), min = Math.min(r, g, bl);
          const sat = max === 0 ? 0 : (max - min) / max;
          let hue = 0;
          if (max !== min) hue = max === r ? (60 * (g - bl)) / (max - min) : max === g ? 60 * (2 + (bl - r) / (max - min)) : 60 * (4 + (r - g) / (max - min));
          if (hue < 0) hue += 360;
          if (a > 0.5 && sat > 0.5 && hue >= 250 && hue <= 290) out.push(`lit purple fill: "${t}"`);
        }
      }
    }
    return [...new Set(out)];
  }, root);
  check(`${name}: whole document clean`, found.length === 0, found.join('; ') || undefined);
}

/** The boxes (CSS px) of the controls named, for w2-account2-review.py's pixel sampling of the screenshot `name`. */
async function keepBoxes(page, name, labels) {
  boxes[name] = {};
  for (const l of labels) {
    const loc = page.getByRole(l.role ?? 'button', { name: l.name, exact: true }).first();
    const bb = await loc.boundingBox().catch(() => null);
    if (bb) boxes[name][l.name] = bb;
  }
}

/** The sign-in step's emailed code, the whole way: email, code, Sign in. */
async function codeSignIn(page) {
  await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 8000 });
  await page.getByRole('textbox', { name: 'Email' }).fill('climber@example.com');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByRole('textbox', { name: 'Code' }).fill('123456');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

const shots = {
  // Item 3 and 1: the poster, its word, the skip pill, the two buttons.
  welcome: async () => {
    const { ctx, page } = await open('/welcome', { me: null, welcomed: false, gym: null });
    await page.waitForSelector('[data-welcome]');
    await sleep(1400);
    await scan(page, 'welcome');
    await shot(page, 'welcome');
    await keepBoxes(page, 'welcome', [{ role: 'link', name: 'I have an account' }, { role: 'button', name: 'Get started' }, { role: 'link', name: 'Look at the map first' }]);
    if (MAPFIRST) {
      const word = await page.locator('[data-welcome] h1').getByText('VEKT', { exact: true }).evaluate((el) => {
        const s = getComputedStyle(el);
        return `${s.fontFamily.split(',')[0]} ${s.fontWeight} ${s.fontVariationSettings} ${s.fontSize}`;
      });
      check('welcome word: Bricolage, opsz 12, 250', /Bricolage/.test(word) && /250/.test(word) && /opsz.*12/.test(word), word);
      const skip = page.locator('[data-welcome-skip]');
      const sb = await skip.boundingBox();
      check('welcome skip: a glass pill 44 px tall, no underline', sb && sb.height >= 44 && (await skip.evaluate((el) => !!el.closest('.vekt-glass-photo') && !getComputedStyle(el).textDecorationLine.includes('underline'))), sb && `${Math.round(sb.width)}x${Math.round(sb.height)}`);
      await skip.click();
      await page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
      await page.waitForSelector('[data-map-first-hud], [data-dock-bar]', { timeout: 8000 }).catch(() => {});
      check('welcome skip: the map with its HUD, no tab bar', path(page) === '/' && (await page.locator('[data-dock-bar]').count()) > 0 && (await page.locator('nav[aria-label="Main"]').count()) === 0, path(page));
      await sleep(900);
      await shot(page, 'welcome-skip-map');
    }
    await ctx.close();
    // Get started and I have an account open onboarding; its Close lands on the map.
    for (const label of ['Get started', 'I have an account']) {
      const o = await open('/welcome', { me: null, welcomed: false, gym: null });
      await o.page.waitForSelector('[data-welcome]');
      await o.page.getByText(label, { exact: true }).click();
      await o.page.waitForURL((u) => u.pathname === '/onboarding', { timeout: 5000 }).catch(() => {});
      check(`welcome ${label}: onboarding`, path(o.page).startsWith('/onboarding'), path(o.page));
      if (label === 'Get started') {
        await o.page.getByRole('link', { name: 'Close' }).click();
        await o.page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
        check('onboarding Close (no next): the map', path(o.page) === '/', path(o.page));
      }
      await o.ctx.close();
    }
  },
  // Item 1 and 2: every onboarding step, whole-document scans, the poster controls' boxes.
  onboarding: async () => {
    {
      const { ctx, page } = await open('/onboarding', { me: null, gym: null });
      await page.getByRole('button', { name: 'Silver Street', exact: true }).waitFor();
      await sleep(900);
      await scan(page, 'onboarding gym');
      await shot(page, 'onboarding-gym');
      await keepBoxes(page, 'onboarding-gym', [{ name: 'Silver Street' }, { role: 'link', name: 'Close' }]);
      await page.getByRole('button', { name: 'Silver Street', exact: true }).click();
      await page.getByRole('heading', { name: 'Sign in' }).waitFor();
      await sleep(900);
      await scan(page, 'onboarding sign-in');
      await shot(page, 'onboarding-signin');
      await keepBoxes(page, 'onboarding-signin', [{ name: 'Email me a code' }, { role: 'link', name: 'Close' }]);
      await page.getByRole('textbox', { name: 'Email' }).fill('climber@example.com');
      await page.getByRole('button', { name: 'Email me a code' }).click();
      await page.getByRole('textbox', { name: 'Code' }).waitFor();
      await sleep(800);
      await scan(page, 'onboarding code');
      await shot(page, 'onboarding-code');
      await keepBoxes(page, 'onboarding-code', [{ name: 'Sign in' }, { name: 'Use a different email' }]);
      await ctx.close();
    }
    {
      const { ctx, page } = await open('/onboarding', { me: null, providers: { google: true, magicLink: false, preview: true, apple: true, emailOtp: true, devSignIn: true } });
      await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
      await sleep(900);
      await scan(page, 'onboarding every provider');
      await ctx.close();
    }
    {
      const { ctx, page } = await open('/onboarding', { me: NEW });
      await page.getByRole('heading', { name: 'Profile' }).waitFor();
      await sleep(900);
      await scan(page, 'onboarding profile');
      await shot(page, 'onboarding-profile');
      // Errors on the profile step: a bad year, then no agreement.
      await page.getByLabel('Display name').fill('Mathew');
      await page.getByLabel('Birth year').fill('19');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.getByText('Enter a four-digit year.').waitFor({ timeout: 4000 }).catch(() => {});
      check('profile: a bad year says so', (await page.getByText('Enter a four-digit year.').count()) === 1);
      await page.getByLabel('Birth year').fill('1990');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.getByText('Agree to the Terms and Privacy Policy to continue.').waitFor({ timeout: 4000 }).catch(() => {});
      check('profile: no agreement says so', (await page.getByText('Agree to the Terms and Privacy Policy to continue.').count()) === 1);
      await sleep(400);
      await shot(page, 'onboarding-profile-errors');
      await ctx.close();
    }
    {
      const { ctx, page } = await open('/onboarding', { me: { ...ME, nameReset: true } });
      await page.getByText('Pick a new name.').waitFor();
      await sleep(700);
      await scan(page, 'onboarding name reset');
      check('name reset: no Close', (await page.getByRole('link', { name: 'Close' }).count()) === 0);
      await ctx.close();
    }
    if (!MAPFIRST) {
      // Switch off: the three how-to panels, as before.
      const { ctx, page } = await open('/onboarding');
      for (const [i, head] of ['Log your sends', 'Take walls', 'Play every week'].entries()) {
        await page.getByRole('heading', { name: head }).waitFor();
        await sleep(800);
        await shot(page, `onboarding-howto-${i + 1}`);
        if (i < 2) await page.getByRole('button', { name: 'Next' }).click();
      }
      await ctx.close();
    }
  },
  // Item 2: the round trips. A sheet's Sign in, the code, back on that sheet; a new account through the profile.
  roundtrips: async () => {
    if (!MAPFIRST) return;
    for (const [from, sheetName, rowText] of [
      ['/inbox', 'inbox', 'Sign in'],
      ['/settings', 'settings', 'Sign in'],
    ]) {
      const { ctx, page, posts } = await open(from, { me: null });
      await page.waitForSelector(`[data-sheet="${sheetName}"]`);
      await sheet(page).locator('button', { hasText: rowText }).first().click();
      await page.waitForURL((u) => u.pathname === '/onboarding', { timeout: 5000 }).catch(() => {});
      check(`${from} signed out: Sign in opens onboarding with next`, path(page) === `/onboarding?next=${encodeURIComponent(from)}`, path(page));
      await codeSignIn(page);
      await page.waitForURL((u) => u.pathname === from, { timeout: 8000 }).catch(() => {});
      await page.waitForSelector(`[data-sheet="${sheetName}"]`, { timeout: 8000 }).catch(() => {});
      await sleep(900);
      const signedIn = sheetName === 'inbox' ? (await page.locator('[data-sheet="inbox"] [data-inbox-item]').count()) > 0 : (await page.locator('[data-sheet="settings"] [data-sheet-title]').first().innerText()) === 'Settings' && (await sheet(page).getByText('Delete account').count()) > 0;
      check(`${from}: after the emailed code, back on the ${sheetName} sheet, signed in`, path(page) === from && signedIn, path(page));
      check(`${from}: the code was sent and used`, posts.some((p) => p[0] === 'send-code') && posts.some((p) => p[0] === 'sign-in'));
      await shot(page, `roundtrip-${sheetName}`);
      await page.goBack();
      await sleep(900);
      check(`${from}: Back after the round trip does not land on onboarding`, !path(page).startsWith('/onboarding'), path(page));
      await ctx.close();
    }
    {
      // A new account: Sign in on the Inbox sheet, the code, then the profile step (with the terms), then the Inbox sheet.
      const { ctx, page, state, posts } = await open('/inbox', { me: null });
      state.after = NEW;
      await page.waitForSelector('[data-sheet="inbox"]');
      await sheet(page).locator('button', { hasText: 'Sign in' }).first().click();
      await codeSignIn(page);
      await page.getByRole('heading', { name: 'Profile' }).waitFor({ timeout: 8000 });
      check('new account: the profile step follows the code, next kept', path(page) === '/onboarding?next=%2Finbox', path(page));
      await page.getByLabel('Display name').fill('Mathew');
      await page.getByLabel('Birth year').fill('1990');
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.waitForURL((u) => u.pathname === '/inbox', { timeout: 8000 }).catch(() => {});
      await page.waitForSelector('[data-sheet="inbox"] [data-inbox-item]', { timeout: 8000 }).catch(() => {});
      check('new account: Save goes back to the Inbox sheet', path(page) === '/inbox' && (await page.locator('[data-sheet="inbox"] [data-inbox-item]').count()) > 0, path(page));
      check('new account: the profile carried the terms', posts.some((p) => p[0] === 'profile' && p[1].acceptTerms === true), JSON.stringify(posts.filter((p) => p[0] === 'profile')));
      await ctx.close();
    }
    {
      // Close with next: back to the sheet that sent the climber, in place of onboarding's entry.
      const { ctx, page } = await open('/onboarding?next=%2Finbox', { me: null });
      await page.getByRole('heading', { name: 'Sign in' }).waitFor();
      await page.getByRole('link', { name: 'Close' }).click();
      await page.waitForURL((u) => u.pathname === '/inbox', { timeout: 5000 }).catch(() => {});
      await page.waitForSelector('[data-sheet="inbox"]', { timeout: 8000 }).catch(() => {});
      check('onboarding Close with next=/inbox: the Inbox sheet', path(page) === '/inbox' && (await page.locator('[data-sheet="inbox"]').count()) === 1, path(page));
      await ctx.close();
    }
    for (const [next, to] of [
      ['%2F%2Fevil.example%2Fx', '/'],
      ['https%3A%2F%2Fevil.example', '/'],
      ['%2Fonboarding%3Fnext%3D%252Finbox', '/'],
      [encodeURIComponent(`/climb/${CLIMB.id}`), `/climb/${encodeURIComponent(CLIMB.id)}`],
    ]) {
      const { ctx, page } = await open(`/onboarding?next=${next}`, { me: null });
      await codeSignIn(page);
      await page.waitForURL((u) => u.pathname !== '/onboarding', { timeout: 8000 }).catch(() => {});
      await sleep(500);
      check(`sign-in with next=${decodeURIComponent(next)}: ${to}`, path(page) === to, path(page));
      await ctx.close();
    }
  },
  // Item 1: the plain pages, whole document.
  pages: async () => {
    for (const [name, url, ready, opts] of [
      ['agree', '/agree', 'heading:New terms', { me: { ...ME, termsAccepted: false } }],
      ['privacy', '/privacy', 'heading:What VEKT stores', {}],
      ['terms', '/terms', 'heading:No tolerance for abuse', { me: null }],
      ['restore', '/restore', 'heading:Restore your account?', { me: { ...ME, deletedAt: T - 86.4e6 } }],
      ['delete-page', '/settings/delete', 'text:Delete my account', {}],
      ['not-found', '/no-such-page', 'heading:Not found', {}],
      ['kaya', '/link-kaya', 'text:Linking Kaya isn’t open yet.', {}],
      ['admin', '/admin/reports', 'text:Rude Name 42', {}],
    ]) {
      const { ctx, page } = await open(url, { ...opts, pin: true });
      const [kind, v] = ready.split(/:(.*)/);
      await (kind === 'heading' ? page.getByRole('heading', { name: v }) : page.getByText(v).first()).waitFor({ timeout: 8000 });
      await sleep(800);
      await scan(page, name);
      await shot(page, name);
      if (name === 'agree' && MAPFIRST) {
        const link = await page.getByRole('link', { name: 'Terms' }).evaluate((el) => getComputedStyle(el).textDecorationLine);
        check('agree: the Terms link has no underline', !link.includes('underline'), link);
      }
      if (name === 'kaya' && MAPFIRST) {
        await page.getByRole('link', { name: 'Open the map' }).click();
        await page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
        check('kaya: Open the map', path(page) === '/', path(page));
      }
      if (name === 'admin') {
        // Switch on: the destructive labels red and the clip the kit's link row. Switch off: as before (no red, the old link).
        const red = await page.locator('button span.text-\\[\\#FF6961\\]').allInnerTexts();
        const wantRed = MAPFIRST ? ['Remove', 'Suspend 7 days', 'Suspend for good', 'Remove', 'Suspend 7 days', 'Suspend for good'] : [];
        check(`admin: ${MAPFIRST ? 'Remove and both suspends red, Keep and Seen not' : 'no red labels (as before)'}`, JSON.stringify(red) === JSON.stringify(wantRed), JSON.stringify(red));
        const clip = page.getByRole('link', { name: 'Open clip' });
        check(`admin: the clip ${MAPFIRST ? 'is a link row' : 'link'} to the file, opened in a new tab`, (await clip.getAttribute('href'))?.endsWith('/api/clips/v1.mp4') && (await clip.getAttribute('target')) === '_blank' && (await page.locator('[data-row="clip"]').count()) === (MAPFIRST ? 1 : 0), await clip.getAttribute('href'));
        await page.getByRole('button', { name: 'Suspend for good' }).first().click();
        await page.getByText('Suspend for good? They can’t pick a name again.').waitFor();
        check(`admin: the confirm is ${MAPFIRST ? 'red' : 'not red (as before)'}`, (await page.getByRole('button', { name: 'Yes, suspend for good' }).locator('span.text-\\[\\#FF6961\\]').count()) === (MAPFIRST ? 1 : 0));
        await sleep(400);
        await shot(page, 'admin-confirm');
      }
      await ctx.close();
    }
  },
  // Item 4 and 6: the Settings sheet, scrolled whole, its pages, the import rows, Delete account.
  settings: async () => {
    const { ctx, page } = await open('/settings', { setter: true });
    await page.waitForSelector(MAPFIRST ? '[data-sheet="settings"]' : 'h1');
    await sleep(1200);
    await scan(page, 'settings root', MAPFIRST ? '[data-sheet="settings"]' : 'body');
    await shot(page, 'settings');
    if (!MAPFIRST) {
      await page.locator('[data-import]').scrollIntoViewIfNeeded();
      await sleep(500);
      await shot(page, 'settings-import');
      return ctx.close();
    }
    // The sheet's own scroller, to the end.
    await page.evaluate(() => {
      const s = [...document.querySelectorAll('[data-sheet="settings"] *')].find((el) => el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY));
      if (s) s.scrollTop = s.scrollHeight;
    });
    await sleep(700);
    await shot(page, 'settings-end');
    for (const [title, sel] of [
      ['Notifications', '[data-sheet-page="notifications"]'],
      ['Your data', '[data-sheet-page="data"]'],
      ['Delete account', '[data-sheet-page="delete"]'],
    ]) {
      await sheet(page).locator('button', { hasText: title }).first().click();
      await page.waitForSelector(sel, { timeout: 5000 });
      await sleep(700);
      await scan(page, `settings ${title}`, '[data-sheet="settings"]');
      if (title === 'Your data') {
        await page.locator('[data-import]').scrollIntoViewIfNeeded();
        await sleep(400);
        await shot(page, 'settings-data');
        await page.locator('[data-import-row]').getByRole('button', { name: 'Remove' }).click();
        await page.getByText('Remove these 42 climbs from your pyramid?').waitFor();
        const red = await page.locator('[data-import-row]').getByRole('button', { name: 'Remove' }).locator('span.text-\\[\\#FF6961\\]').count();
        check('import: the confirming Remove is red, Keep is not', red === 1 && (await page.locator('[data-import-row]').getByRole('button', { name: 'Keep' }).locator('span.text-\\[\\#FF6961\\]').count()) === 0, red);
        await shot(page, 'settings-data-remove');
      }
      if (title === 'Delete account') {
        await shot(page, 'settings-delete-pushed');
        const goes = await page.locator('[data-delete-account] li').allInnerTexts();
        check('delete: the list for someone in no crew', !goes.includes('Your crew membership'), goes.join(' | '));
      }
      await page.getByRole('button', { name: 'Back' }).click();
      await page.waitForSelector('[data-sheet-page="root"]', { timeout: 5000 });
      await sleep(500);
    }
    await ctx.close();
  },
  // Item 5: inbox items over the map.
  inbox: async () => {
    const { ctx, page } = await open('/inbox', { pin: true });
    await page.waitForSelector(MAPFIRST ? '[data-sheet="inbox"] [data-inbox-item]' : '[data-inbox-item]');
    await sleep(1200);
    await scan(page, 'inbox', MAPFIRST ? '[data-sheet="inbox"]' : 'body');
    await shot(page, 'inbox');
    if (!MAPFIRST) return ctx.close();
    await ctx.close();
    for (const [title, expect, sel] of [
      ['Sam followed you', '/climber/u2', '[data-sheet]'],
      [`Jo also commented`, 'thread', '[data-row="open-climb"]'],
      ['Lena commented on your session', 'thread', '[data-thread]'],
    ]) {
      const o = await open('/inbox');
      await o.page.waitForSelector('[data-sheet="inbox"] [data-inbox-item]');
      await sheet(o.page).locator('[data-inbox-item]', { hasText: title }).first().click();
      await o.page.waitForSelector(sel, { timeout: 6000 }).catch(() => {});
      await sleep(700);
      if (expect === 'thread') {
        check(`inbox "${title}": its thread inside the sheet`, path(o.page) === '/inbox' && (await o.page.locator(sel).count()) > 0, path(o.page));
        await scan(o.page, `inbox thread "${title}"`, '[data-sheet="inbox"]');
        if (title.startsWith('Jo')) {
          await shot(o.page, 'inbox-climb-thread');
          await o.page.locator('[data-row="open-climb"]').click();
          await o.page.waitForURL((u) => u.pathname.startsWith('/climb/'), { timeout: 5000 }).catch(() => {});
          await o.page.waitForSelector('[data-sheet="climb"]', { timeout: 6000 }).catch(() => {});
          await sleep(900);
          check('Open the climb: the climb sheet over the map, no old page', path(o.page) === `/climb/${encodeURIComponent(CLIMB.id)}` && (await o.page.locator('[data-sheet="climb"]').count()) === 1 && (await o.page.locator('nav[aria-label="Main"]').count()) === 0, path(o.page));
          await shot(o.page, 'inbox-open-climb');
        }
      } else {
        await o.page.waitForURL((u) => u.pathname === expect, { timeout: 5000 }).catch(() => {});
        check(`inbox "${title}": ${expect} as a sheet`, path(o.page) === expect && (await o.page.locator('[data-sheet]').count()) === 1 && (await o.page.locator('nav[aria-label="Main"]').count()) === 0, path(o.page));
      }
      await o.ctx.close();
    }
    // A wall item: the map, with the wall in view once ?wall= is handled (TRIAL=1 has shell2's glide).
    const o = await open('/inbox');
    await o.page.waitForSelector('[data-sheet="inbox"] [data-inbox-item]');
    await sheet(o.page).locator('[data-inbox-item]', { hasText: `Ana took ${WALL.name}` }).first().click();
    await o.page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
    await sleep(2600);
    const glided = (await o.page.locator('[data-control="back"]').count()) === 1;
    check(`inbox wall item: the map, sheet closed${TRIAL ? ', the camera on the wall' : ''}`, path(o.page).startsWith('/') && (await o.page.locator('[data-sheet]').count()) === 0 && (!TRIAL || glided), `${path(o.page)} glided=${glided}`);
    await shot(o.page, 'inbox-wall-item');
    await o.ctx.close();
  },
  // TRIAL=1 only: /settings/delete at its real address (shell2's sheetOf), signed in, signed out and back.
  'settings-delete-real': async () => {
    if (!MAPFIRST || !TRIAL) return;
    {
      const { ctx, page } = await open('/settings/delete');
      await page.waitForSelector('[data-sheet="settings"] [data-sheet-page="delete"]', { timeout: 8000 });
      await sleep(1100);
      check('/settings/delete: the Settings sheet on Delete account over the map', (await page.locator('[data-sheet-title]').first().innerText()) === 'Delete account' && (await page.locator('[data-dock-bar], [data-map-first-hud]').count()) > 0);
      await scan(page, '/settings/delete sheet', '[data-sheet="settings"]');
      await shot(page, 'settings-delete-real');
      await page.getByRole('button', { name: 'Back' }).click();
      await page.waitForSelector('[data-sheet-page="root"]', { timeout: 5000 }).catch(() => {});
      await sleep(700);
      check('/settings/delete: Back goes to Settings', (await page.locator('[data-sheet-title]').first().innerText()) === 'Settings');
      await shot(page, 'settings-delete-real-back');
      await page.getByRole('button', { name: 'Close' }).first().click();
      await page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
      await sleep(700);
      check('/settings/delete: Close lands on the map', path(page) === '/' && (await page.locator('[data-sheet]').count()) === 0, path(page));
      await ctx.close();
    }
    {
      const { ctx, page } = await open('/settings/delete', { me: null });
      await page.waitForSelector('[data-sheet="settings"] [data-sheet-page="delete"]', { timeout: 8000 });
      await page.getByText('Sign in to change this.').waitFor();
      check('/settings/delete signed out: no Delete my account', (await page.getByText('Delete my account').count()) === 0);
      await shot(page, 'settings-delete-real-signed-out');
      await page.locator('[data-row="sign-in"]').click();
      await page.waitForURL((u) => u.pathname === '/onboarding', { timeout: 5000 }).catch(() => {});
      check('/settings/delete signed out: Sign in carries the address', path(page) === '/onboarding?next=%2Fsettings%2Fdelete', path(page));
      await codeSignIn(page);
      await page.waitForURL((u) => u.pathname === '/settings/delete', { timeout: 8000 }).catch(() => {});
      await page.waitForSelector('[data-sheet="settings"] [data-sheet-page="delete"]', { timeout: 8000 }).catch(() => {});
      await page.getByText('Delete my account').first().waitFor({ timeout: 6000 }).catch(() => {});
      await sleep(800);
      check('/settings/delete: after sign-in, the sheet on Delete account with its button', path(page) === '/settings/delete' && (await page.getByText('Delete my account').count()) > 0, path(page));
      await shot(page, 'settings-delete-real-after-signin');
      await ctx.close();
    }
  },
  // Measurement only: the welcome with the mock-up's own .gph values (round2/screens.html) laid over tokens.css's
  // .vekt-glass-photo for this page, so w2-account2-review.py can compare how far each lifts off the poster.
  'glass-trial': async () => {
    if (!MAPFIRST) return;
    const { ctx, page } = await open('/welcome', { me: null, welcomed: false, gym: null });
    await page.waitForSelector('[data-welcome]');
    await page.addStyleTag({ content: '.vekt-glass-photo { background: linear-gradient(160deg, rgb(255 255 255 / 0.2), rgb(255 255 255 / 0.07)), rgb(20 6 70 / 0.2) !important; }' });
    await sleep(1400);
    await shot(page, 'welcome-mockup-glass');
    await keepBoxes(page, 'welcome-mockup-glass', [{ role: 'link', name: 'I have an account' }, { role: 'link', name: 'Look at the map first' }]);
    await ctx.close();
  },
  // Dark only: a light colour scheme changes nothing on a few pages.
  dark: async () => {
    if (!MAPFIRST) return;
    for (const [url, ready, opts] of [
      ['/privacy', 'heading:What VEKT stores', {}],
      ['/settings', 'sel:[data-sheet="settings"]', {}],
      ['/onboarding', 'heading:Profile', { me: NEW }],
    ]) {
      const bgs = [];
      for (const scheme of ['dark', 'light']) {
        const { ctx, page } = await open(url, { ...opts, scheme });
        const [kind, v] = ready.split(/:(.*)/);
        await (kind === 'heading' ? page.getByRole('heading', { name: v }).waitFor() : page.waitForSelector(v));
        await sleep(900);
        bgs.push((await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: 844 } })).toString('base64').length);
        bgs.push(await page.evaluate(() => getComputedStyle(document.body).backgroundColor + ' ' + getComputedStyle(document.body).color));
        await ctx.close();
      }
      check(`${url}: same colours under a light scheme`, bgs[1] === bgs[3], `${bgs[1]} / ${bgs[3]}`);
    }
  },
  desktop: async () => {
    for (const [name, url, ready, opts] of [
      ['welcome', '/welcome', '[data-welcome]', { me: null, welcomed: false, gym: null }],
      ['onboarding-signin', '/onboarding', 'form', { me: null }],
      ['settings', '/settings', MAPFIRST ? '[data-sheet="settings"]' : 'h1', { setter: true }],
      ['inbox', '/inbox', MAPFIRST ? '[data-sheet="inbox"] [data-inbox-item]' : '[data-inbox-item]', {}],
      ['admin', '/admin/reports', 'li', {}],
    ]) {
      const { ctx, page } = await open(url, { ...opts, w: 1280, h: 800 });
      await page.waitForSelector(ready);
      await sleep(1400);
      await scan(page, `desktop ${name}`, ['settings', 'inbox'].includes(name) && MAPFIRST ? '[data-sheet]' : 'body');
      await shot(page, `desktop-${name}`);
      await ctx.close();
    }
  },
};

const want = process.argv.slice(2);
for (const [name, run] of Object.entries(shots)) {
  if (want.length && !want.includes(name)) continue;
  try {
    await run();
    console.log(name, 'ran');
  } catch (e) {
    errors.push(`${name}: ${e.message.split('\n')[0]}`);
    console.log(name, 'FAILED', e.message.split('\n')[0]);
    if (current) {
      await current.page.screenshot({ path: `${OUT}/FAILED-${name}.png` }).catch(() => {});
      console.log(`  at ${current.page.url()}: ${(await current.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)}`);
      await current.ctx.close().catch(() => {});
    }
  }
}
await b.close();
// Merged with an earlier run's, so a run of a few names keeps the others' boxes.
const kept = fs.existsSync(`${OUT}/boxes.json`) ? JSON.parse(fs.readFileSync(`${OUT}/boxes.json`, 'utf8')) : {};
fs.writeFileSync(`${OUT}/boxes.json`, JSON.stringify({ ...kept, ...boxes }, null, 1));
console.log(checks.join('\n'));
console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'console clean, every check passed');
process.exitCode = errors.length ? 1 : 0;
