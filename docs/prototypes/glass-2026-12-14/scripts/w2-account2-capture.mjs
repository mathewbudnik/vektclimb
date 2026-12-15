// Stills and a click-through of the account pages with the map-first switch on (glass swarm wave 2, account2): welcome,
// every onboarding step, agree, the legal pages, restore, delete account, not found, admin reports, Kaya, and the settings
// and inbox sheets over the map. Chromium with GPU raster, 390x844 at DPR 2, the API mocked by route interception
// (account-shots.mjs from wave 1, adapted). Each still also gets checks for old chrome: no tab bar, no old header, no
// underlined text, no lit purple control. Flow checks: onboarding leaves for the map or the sheet in ?next=, the Settings
// sheet opens on Delete account at /settings/delete (through lab/preview/account2.tsx until map2's sheetOf lands).
//   node w2-account2-capture.mjs [names...]   needs a vite server on PORT (5406). MAPFIRST=0 captures with the switch off
//   (stills only: the old pages are meant to keep their old look there, so the old-chrome checks are skipped).
// PNGs go to $OUT (default the scratchpad); w2-account2-jpegs.py turns them into the JPEGs in ../w2-account2/.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-account2';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5406';
const MAPFIRST = process.env.MAPFIRST !== '0';
const OUT = process.env.OUT ?? `/private/tmp/claude-501/s/093841890009/scratchpad/w2-account2/png${MAPFIRST ? '' : '-off'}`;
fs.mkdirSync(OUT, { recursive: true });
const BASE = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const mem = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/memorial-gym.json`, 'utf8');
const SST = JSON.parse(sst);
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

const T = Date.now();
const ME = {
  id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true },
  kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null }, ink: 'aqua', body: { heightCm: 178, reachCm: 183 },
  showName: true, privateAccount: false, push: { wallTaken: true, newSet: true, crewSend: true, league: true, bounties: true, comment: true, reply: true, respect: true, follow: true, friendGrade: true, quiet: true, devices: 1 },
};
const WALL = SST.walls[0];
const CLIMB = SST.climbs.find((c) => c.wallId === WALL.id && /^V\d+$/.test(c.grade ?? '')) ?? SST.climbs[0];
const person = (userId, name, ink) => ({ userId, name, ink, grade: 'V5', followable: true, following: true });
const INBOX = {
  unread: 3,
  items: [
    { id: 'c1', kind: 'comment', at: T - 6 * 60e3, title: 'Lena commented on your session', detail: 'That Pearl finish is so good. Heel hook?', href: '/session/u1%3Asst%3A2026-12-14' },
    { id: 'f1', kind: 'follow', at: T - 40 * 60e3, title: 'Sam followed you', detail: null, href: '/climber/u2' },
    { id: 'w1', kind: 'wall_taken', at: T - 2 * 3.6e6, title: `Ana took ${WALL.name}`, detail: '2 more sends take it back', href: `/?gym=sst&wall=${encodeURIComponent(WALL.id)}`, cta: 'Take it back' },
    { id: 'r1', kind: 'respect', at: T - 26 * 3.6e6, title: 'Lena gave you Respect', detail: null, href: '/session/u1%3Asst%3A2026-12-13' },
    { id: 's1', kind: 'new_set', at: T - 2 * 86.4e6, title: `New set on ${WALL.name}`, detail: '6 climbs, V1 to V7', href: `/?gym=sst&wall=${encodeURIComponent(WALL.id)}` },
    { id: 'p1', kind: 'reply', at: T - 3 * 86.4e6, title: `Jo also commented on ${CLIMB.grade} on ${WALL.name}`, detail: 'Left hand pinch, then trust the smear.', href: `/climb/${encodeURIComponent(CLIMB.id)}` },
  ],
};
const SESSION = {
  id: 'u1:sst:2026-12-14', person: person('u1', 'Mathew', 'aqua'), own: true, private: false, gym: 'sst', day: '2026-12-14', startAt: T - 5 * 3.6e6,
  minutes: 95, sends: 7, flashes: 2, hardest: 'V5', piecesTaken: [], pieceNames: [], climbs: [],
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 2 }, mine: [] },
  comments: [
    { id: 'k0', author: person('u2', 'Sam', 'teal'), body: 'Saw you working it. I want the beta next time.', at: T - 50 * 60e3, own: false },
    { id: 'k1', author: person('u3', 'Lena', 'pink'), body: 'That Pearl finish is so good. Heel hook?', at: T - 6 * 60e3, own: false },
  ],
};
/** The climb page the worker would send for CLIMB (all-capture.mjs's climbPage). */
const CLIMB_PAGE = {
  id: CLIMB.id, gymSlug: 'sst', wallId: CLIMB.wallId, wallName: WALL.name, grade: CLIMB.grade, gradeNumeric: CLIMB.gradeNumeric, kind: 'boulder', holdColor: CLIMB.holdColor, holdColor2: CLIMB.holdColor2,
  setDate: WALL.setStartedAt ?? null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 12, recentSenders: [], youSent: false, youProject: false, live: true,
  rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null }, crowdStars: { average: 4.2, count: 18 },
};
const CLIMB_COMMENTS = { items: [{ id: 'q1', author: person('u5', 'Jo', null), body: 'Left hand pinch, then trust the smear.', at: T - 3 * 86.4e6, own: false }], total: 1, nextCursor: null };
const REPORTS = {
  items: [
    { targetType: 'player', targetId: 'u9', label: 'Rude Name 42', held: true, reports: [{ reason: 'harassment', note: 'Name is an insult.', at: T - 3.6e6 }] },
    { targetType: 'comment', targetId: 'k7', label: 'Get off my wall', held: false, reports: [{ reason: 'spam', note: null, at: T - 5 * 3.6e6 }, { reason: 'harassment', note: 'Posted it three times.', at: T - 4 * 3.6e6 }] },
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

/** A page with the API mocked. `me` null = signed out. Returns the page and a log of where it navigated. */
let current = null;
async function open(url, { me = ME, inbox = INBOX, gym = 'sst', welcomed = true, setter = false, w = 390, h = 844, providers } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  current = { ctx, page };
  if (process.env.DEBUG) page.on('response', (res) => res.url().includes('/api/') && console.log('res', res.status(), res.url()));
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
  // Anything under /api that no mock answers: a 404, so the page shows its error state instead of hanging.
  await page.route('**/api/**', (r) => (process.env.DEBUG && console.log('404', r.request().url()), json(r, { error: 'not_found' }, 404)));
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
  await page.route('**/api/me/following', (r) => json(r, { people: [{ userId: 'u3', name: 'Lena' }, { userId: 'u2', name: 'Sam' }] }));
  await page.route('**/api/blocks', (r) => json(r, { blocked: [{ userId: 'u7', displayName: 'Kai' }] }));
  await page.route('**/api/me/imports', (r) => json(r, { imports: [{ id: 'i1', at: T - 9 * 86.4e6, added: 42 }] }));
  await page.route('**/api/sessions/**', (r) => json(r, SESSION));
  await page.route(`**/api/climbs/${encodeURIComponent(CLIMB.id)}`, (r) => json(r, CLIMB_PAGE));
  await page.route(`**/api/climbs/${encodeURIComponent(CLIMB.id)}/comments*`, (r) => json(r, CLIMB_COMMENTS));
  await page.route('**/api/admin/reports', (r) => json(r, REPORTS));
  await page.route('**/api/auth/get-session', (r) => (state.me ? json(r, { session: { id: 's' }, user: { id: 'u1', email: 'climber@example.com', name: 'Mathew' } }) : json(r, null)));
  await page.route('**/api/auth/providers', (r) => json(r, providers ?? { google: false, magicLink: false, preview: false, apple: false, emailOtp: true, devSignIn: false }));
  await page.route('**/api/setter/me', (r) => (setter ? json(r, { email: 'climber@example.com', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] }) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/push/key', (r) => json(r, { publicKey: null }));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.goto(`${BASE}${url}`);
  return { ctx, page, state };
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const path = (page) => new URL(page.url()).pathname + new URL(page.url()).search;

/** A still of the real map (switch on), for the preview's page behind the sheet; taken once. */
let mapStill = null;
async function mapBg() {
  if (mapStill) return mapStill;
  const { ctx, page } = await open('/');
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 }).catch(() => {});
  await sleep(2200);
  mapStill = await page.screenshot();
  await ctx.close();
  return mapStill;
}
const sheet = (page) => page.locator('[data-sheet]');
const row = (page, title) => sheet(page).locator('button', { hasText: title }).first();

/**
 * Old chrome on screen: the tab bar, the old Frame header (a hairline bar with a centred title), underlined text, and a
 * filled control in the old indigo (vekt-cta) or a lit purple one. Visible elements only.
 */
async function oldChrome(page, name) {
  if (!MAPFIRST) return;
  const found = await page.evaluate(() => {
    const out = [];
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && r.bottom > 0 && r.top < innerHeight;
    };
    if ([...document.querySelectorAll('nav[aria-label="Main"], .vekt-shell-tabs')].some(shown)) out.push('tab bar');
    // design/Frame.tsx's bar: a header with a hairline under it and the screen's h1 in it.
    if ([...document.querySelectorAll('header')].some((h) => shown(h) && h.querySelector('h1') && parseFloat(getComputedStyle(h).borderBottomWidth) > 0)) out.push('old header');
    for (const el of document.querySelectorAll('a, button, span, p, h1, h2, h3, li, label')) {
      if (!shown(el)) continue;
      const s = getComputedStyle(el);
      if (s.textDecorationLine.includes('underline') && el.textContent.trim()) out.push(`underlined: "${el.textContent.trim().slice(0, 40)}"`);
      if (el.classList.contains('vekt-cta')) out.push(`vekt-cta: "${el.textContent.trim().slice(0, 40)}"`);
      // A lit purple fill: a control whose background is a saturated violet (hue 250 to 290, saturation and alpha high).
      if (el.matches('a, button')) {
        const m = s.backgroundColor.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/);
        if (m) {
          const [r, g, bl, a = 1] = m.slice(1).map((x) => (x === undefined ? 1 : Number(x)));
          const max = Math.max(r, g, bl), min = Math.min(r, g, bl);
          const sat = max === 0 ? 0 : (max - min) / max;
          let hue = 0;
          if (max !== min) hue = max === r ? (60 * (g - bl)) / (max - min) : max === g ? 60 * (2 + (bl - r) / (max - min)) : 60 * (4 + (r - g) / (max - min));
          if (hue < 0) hue += 360;
          if (a > 0.5 && sat > 0.5 && hue >= 250 && hue <= 290) out.push(`lit purple: "${el.textContent.trim().slice(0, 40)}"`);
        }
      }
    }
    return [...new Set(out)];
  });
  check(`${name}: no old chrome`, found.length === 0, found.join('; ') || undefined);
}

const shots = {
  welcome: async () => {
    const { ctx, page } = await open('/welcome', { me: null, welcomed: false, gym: null });
    await page.waitForSelector('[data-welcome]');
    await sleep(1400);
    await oldChrome(page, 'welcome');
    await shot(page, 'welcome');
    if (MAPFIRST) {
      const skip = page.locator('[data-welcome-skip]');
      const box = await skip.boundingBox();
      check('Look at the map first is a 44 px glass pill', box && box.height >= 44 && (await skip.evaluate((el) => !!el.closest('.vekt-glass-photo'))), box && `${Math.round(box.width)}x${Math.round(box.height)}`);
      await skip.click();
      await page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
      check('Look at the map first opens the map', path(page) === '/', path(page));
    }
    await ctx.close();
  },
  'onboarding-gym': async () => {
    const { ctx, page } = await open('/onboarding', { me: null, gym: null });
    await page.getByRole('button', { name: 'Silver Street', exact: true }).waitFor();
    await sleep(900);
    await oldChrome(page, 'onboarding-gym');
    await shot(page, 'onboarding-gym');
    await page.getByRole('button', { name: 'Silver Street', exact: true }).click();
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
    await sleep(900);
    await oldChrome(page, 'onboarding-signin');
    await shot(page, 'onboarding-signin');
    await ctx.close();
  },
  // Every sign-in way the web shows at once: Google, the emailed code, the preview key and the test accounts (staging).
  'onboarding-providers': async () => {
    const { ctx, page } = await open('/onboarding', { me: null, providers: { google: true, magicLink: false, preview: true, apple: true, emailOtp: true, devSignIn: true } });
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
    await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
    await sleep(900);
    await oldChrome(page, 'onboarding-providers');
    await shot(page, 'onboarding-providers');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    for (const el of await page.locator('main, [data-onboarding], form').all()) await el.evaluate((n) => n.scrollIntoView({ block: 'end' })).catch(() => {});
    await sleep(600);
    await oldChrome(page, 'onboarding-providers-end');
    await shot(page, 'onboarding-providers-end');
    await ctx.close();
  },
  'onboarding-code': async () => {
    const { ctx, page } = await open('/onboarding', { me: null });
    await page.route('**/api/auth/email-otp/send-verification-otp', (r) => json(r, { success: true }));
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
    await page.getByRole('textbox', { name: 'Email' }).fill('climber@example.com');
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await page.getByRole('button', { name: 'Use a different email' }).waitFor({ timeout: 5000 });
    await sleep(900);
    await oldChrome(page, 'onboarding-code');
    await shot(page, 'onboarding-code');
    await ctx.close();
  },
  'onboarding-profile': async () => {
    const { ctx, page } = await open('/onboarding', { me: { ...ME, displayName: '', birthYear: null, profileComplete: false, termsAccepted: false } });
    await page.getByRole('heading', { name: 'Profile' }).waitFor();
    await sleep(900);
    await oldChrome(page, 'onboarding-profile');
    await shot(page, 'onboarding-profile');
    await ctx.close();
  },
  // Switch on: signed in with a profile, onboarding has nothing left: it goes to ?next= (a sheet) or the map, in place.
  // Switch off: the how-to panels, as before.
  'onboarding-done': async () => {
    if (!MAPFIRST) {
      const { ctx, page } = await open('/onboarding');
      await page.getByRole('heading', { name: 'Log your sends' }).waitFor();
      await sleep(900);
      await shot(page, 'onboarding-howto');
      return ctx.close();
    }
    for (const [from, to] of [
      ['/onboarding', '/'],
      [`/onboarding?next=${encodeURIComponent(`/climb/${CLIMB.id}`)}`, `/climb/${encodeURIComponent(CLIMB.id)}`],
      ['/onboarding?next=%2F%2Fevil.example', '/'],
      ['/onboarding?next=%2Fwelcome', '/'],
    ]) {
      const { ctx, page } = await open(from);
      await page.waitForURL((u) => u.pathname !== '/onboarding', { timeout: 8000 }).catch(() => {});
      await sleep(600);
      check(`${from} goes to ${to}`, path(page) === to, path(page));
      if (to.startsWith('/climb/')) {
        await page.waitForSelector('[data-sheet]', { timeout: 8000 }).catch(() => {});
        check(`${from}: the climb sheet is open over the map`, (await page.locator('[data-sheet]').count()) > 0);
        await sleep(900);
        await shot(page, 'onboarding-next-climb');
      }
      await ctx.close();
    }
  },
  // The whole way through: the Inbox sheet's Finish setting up opens onboarding with ?next=/inbox; Save goes back there.
  'onboarding-next': async () => {
    if (!MAPFIRST) return;
    const { ctx, page, state } = await open('/inbox', { me: { ...ME, displayName: '', birthYear: null, profileComplete: false, termsAccepted: false } });
    let saved = null;
    await page.route('**/api/me/profile', async (r) => {
      // Only the save: the profile's GET goes on to the other mocks.
      if (r.request().method() !== 'POST') return r.fallback();
      saved = r.request().postDataJSON();
      state.me = { ...ME };
      await json(r, { ok: true });
    });
    await page.waitForSelector('[data-sheet="inbox"]');
    await sheet(page).locator('button', { hasText: 'Finish setting up' }).first().click();
    await page.getByRole('heading', { name: 'Profile' }).waitFor();
    check('Finish setting up opens onboarding with ?next=/inbox', path(page) === '/onboarding?next=%2Finbox', path(page));
    await page.getByLabel('Display name').fill('Mathew');
    await page.getByLabel('Birth year').fill('1990');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForURL((u) => u.pathname === '/inbox', { timeout: 8000 }).catch(() => {});
    await page.waitForSelector('[data-sheet="inbox"] [data-inbox-item]', { timeout: 8000 }).catch(() => {});
    await sleep(1100);
    check('Save goes back to the Inbox sheet', path(page) === '/inbox' && (await page.locator('[data-sheet="inbox"] [data-inbox-item]').count()) > 0, path(page));
    check('the profile was saved with the terms', saved?.displayName === 'Mathew' && saved?.birthYear === 1990 && saved?.acceptTerms === true, JSON.stringify(saved));
    await shot(page, 'onboarding-next-inbox');
    // Back from the sheet does not land on onboarding again (it was replaced).
    await page.goBack().catch(() => {});
    await sleep(800);
    check('Back after onboarding does not reopen it', !path(page).startsWith('/onboarding'), path(page));
    await ctx.close();
  },
  'onboarding-name-reset': async () => {
    const { ctx, page } = await open('/onboarding', { me: { ...ME, nameReset: true } });
    await page.getByText('Pick a new name.').waitFor();
    await sleep(900);
    await oldChrome(page, 'onboarding-name-reset');
    await shot(page, 'onboarding-name-reset');
    await ctx.close();
  },
  agree: async () => {
    const { ctx, page } = await open('/agree', { me: { ...ME, termsAccepted: false } });
    await page.getByRole('heading', { name: 'New terms' }).waitFor();
    await sleep(900);
    await oldChrome(page, 'agree');
    await shot(page, 'agree');
    await ctx.close();
  },
  privacy: async () => {
    const { ctx, page } = await open('/privacy');
    await page.getByRole('heading', { name: 'What VEKT stores' }).waitFor();
    await sleep(700);
    await oldChrome(page, 'privacy');
    await shot(page, 'privacy');
    await ctx.close();
  },
  terms: async () => {
    const { ctx, page } = await open('/terms', { me: null });
    await page.getByRole('heading', { name: 'No tolerance for abuse' }).waitFor();
    await sleep(700);
    await oldChrome(page, 'terms');
    await shot(page, 'terms');
    await ctx.close();
  },
  restore: async () => {
    const { ctx, page } = await open('/restore', { me: { ...ME, deletedAt: T - 86.4e6 } });
    await page.getByRole('heading', { name: 'Restore your account?' }).waitFor();
    await sleep(700);
    await oldChrome(page, 'restore');
    await shot(page, 'restore');
    await ctx.close();
  },
  'delete-page': async () => {
    const { ctx, page } = await open('/settings/delete');
    await page.getByText('Delete my account').first().waitFor();
    await sleep(1200);
    await oldChrome(page, 'delete-page');
    await shot(page, 'delete-page');
    await ctx.close();
  },
  'not-found': async () => {
    const { ctx, page } = await open('/no-such-page');
    await page.getByRole('heading', { name: 'Not found' }).waitFor();
    await sleep(700);
    await oldChrome(page, 'not-found');
    await shot(page, 'not-found');
    await ctx.close();
  },
  admin: async () => {
    const { ctx, page } = await open('/admin/reports');
    await page.getByText('Rude Name 42').waitFor();
    await sleep(700);
    await oldChrome(page, 'admin');
    await shot(page, 'admin');
    await ctx.close();
  },
  kaya: async () => {
    const { ctx, page } = await open('/link-kaya');
    await page.getByText('Linking Kaya isn’t open yet.').waitFor();
    await sleep(700);
    await oldChrome(page, 'kaya');
    await shot(page, 'kaya');
    await ctx.close();
  },
  settings: async () => {
    const { ctx, page } = await open('/settings', { setter: true });
    await page.waitForSelector(MAPFIRST ? '[data-sheet="settings"]' : 'h1');
    await sleep(1200);
    await oldChrome(page, 'settings');
    await shot(page, 'settings');
    if (!MAPFIRST) {
      // The old page's import (its view, fed by the hook the sheet shares): unchanged.
      await page.locator('[data-import]').scrollIntoViewIfNeeded();
      await sleep(600);
      await shot(page, 'settings-import');
    }
    await ctx.close();
  },
  inbox: async () => {
    const { ctx, page } = await open('/inbox');
    await page.waitForSelector(MAPFIRST ? '[data-sheet="inbox"] [data-inbox-item]' : '[data-inbox-item]');
    await sleep(1200);
    await oldChrome(page, 'inbox');
    await shot(page, 'inbox');
    if (MAPFIRST) {
      // A wall item opens the map at ?wall= (map2 opens the wall); a climb reply opens its thread, whose row opens the climb sheet.
      await sheet(page).locator('[data-inbox-item]', { hasText: `Ana took ${WALL.name}` }).first().click();
      await page.waitForURL((u) => u.searchParams.has('wall') || u.pathname === '/', { timeout: 5000 }).catch(() => {});
      check('a wall item goes to the map (?wall= or after it was read)', new URL(page.url()).pathname === '/', path(page));
      await ctx.close();
      const second = await open('/inbox');
      await second.page.waitForSelector('[data-sheet="inbox"] [data-inbox-item]');
      await sheet(second.page).locator('[data-inbox-item]', { hasText: 'Jo also commented' }).first().click();
      await second.page.locator('[data-row="open-climb"]').waitFor({ timeout: 5000 });
      await sleep(700);
      await shot(second.page, 'inbox-climb-thread');
      await second.page.locator('[data-row="open-climb"]').click();
      await second.page.waitForURL((u) => u.pathname.startsWith('/climb/'), { timeout: 5000 }).catch(() => {});
      check('Open the climb opens the climb sheet', path(second.page) === `/climb/${encodeURIComponent(CLIMB.id)}` && (await second.page.locator('[data-sheet]').count()) > 0, path(second.page));
      return second.ctx.close();
    }
    await ctx.close();
  },
  'settings-data': async () => {
    if (!MAPFIRST) return;
    const { ctx, page } = await open('/settings');
    await page.waitForSelector('[data-sheet="settings"]');
    await row(page, 'Your data').click();
    await page.waitForSelector('[data-import] [data-import-row]');
    await sleep(800);
    await page.locator('[data-import]').scrollIntoViewIfNeeded();
    await sleep(500);
    await oldChrome(page, 'settings-data');
    await shot(page, 'settings-data');
    await page.locator('[data-import-row]').getByRole('button', { name: 'Remove' }).click();
    await page.getByText('Remove these 42 climbs from your pyramid?').waitFor();
    const red = await page.locator('[data-import-row]').getByRole('button', { name: 'Remove' }).locator('span.text-\\[\\#FF6961\\]').count();
    check('the confirming Remove is red', red === 1, red);
    await page.locator('[data-import]').scrollIntoViewIfNeeded();
    await sleep(500);
    await shot(page, 'settings-data-remove');
    const pick = await page.getByRole('button', { name: 'Import past climbs (CSV)' }).boundingBox();
    check('Import past climbs (CSV) is 44 px or taller', pick && pick.height >= 44, pick && Math.round(pick.height));
    await ctx.close();
  },
  // /settings/delete: the sheet opens on Delete account, with Back to Settings. The host half (sheetOf) is map2's, so this
  // goes through the preview, which mounts the sheet at that address.
  'settings-delete': async () => {
    if (!MAPFIRST) return;
    const bg = await mapBg();
    const { ctx, page } = await open('/lab/preview/account2?path=/settings/delete&bg=1');
    await page.route('**/__account2-bg.png', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: bg }));
    await page.reload();
    await page.waitForSelector('[data-sheet="settings"] [data-sheet-page="delete"]');
    await sleep(1200);
    check('/settings/delete: the sheet is on Delete account', (await page.locator('[data-sheet-title]').first().innerText()) === 'Delete account');
    await oldChrome(page, 'settings-delete');
    await shot(page, 'settings-delete');
    await page.getByRole('button', { name: 'Back' }).click();
    await page.waitForSelector('[data-sheet-page="root"]', { timeout: 5000 }).catch(() => {});
    await sleep(900);
    check('Back goes to Settings', (await page.locator('[data-sheet-title]').first().innerText()) === 'Settings');
    await shot(page, 'settings-delete-back');
    await ctx.close();
  },
  // /settings/delete before the account is known: signed out it offers Sign in (back to this address), never the button.
  'settings-delete-out': async () => {
    if (!MAPFIRST) return;
    for (const [name, me, line] of [
      ['settings-delete-signed-out', null, 'Sign in'],
      ['settings-delete-unfinished', { ...ME, displayName: '', birthYear: null, profileComplete: false }, 'Finish your profile'],
    ]) {
      const { ctx, page } = await open('/lab/preview/account2?path=/settings/delete', { me });
      await page.waitForSelector('[data-sheet="settings"] [data-sheet-page="delete"]');
      await page.getByText('Sign in to change this.').waitFor();
      await sleep(900);
      check(`${name}: no Delete my account`, (await page.getByText('Delete my account').count()) === 0);
      check(`${name}: a ${line} row`, (await page.locator('[data-row="sign-in"]', { hasText: line }).count()) === 1);
      await oldChrome(page, name);
      await shot(page, name);
      await ctx.close();
    }
  },
  desktop: async () => {
    for (const [name, url, ready, opts] of [
      ['welcome', '/welcome', '[data-welcome]', { me: null, welcomed: false, gym: null }],
      ['onboarding-profile', '/onboarding', 'form[aria-label="Profile"]', { me: { ...ME, displayName: '', birthYear: null, profileComplete: false, termsAccepted: false } }],
      ['settings', '/settings', MAPFIRST ? '[data-sheet="settings"]' : 'h1', { setter: true }],
      ['admin', '/admin/reports', 'li', {}],
    ]) {
      const { ctx, page } = await open(url, { ...opts, w: 1280, h: 800 });
      await page.waitForSelector(ready);
      await sleep(1400);
      await oldChrome(page, `desktop-${name}`);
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
    // What the page showed when it failed, for the log.
    if (current) {
      await current.page.screenshot({ path: `${OUT}/FAILED-${name}.png` }).catch(() => {});
      console.log(`  at ${current.page.url()}: ${(await current.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)}`);
      await current.ctx.close().catch(() => {});
    }
  }
}
await b.close();
console.log(checks.join('\n'));
console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'console clean, every check passed');
process.exitCode = errors.length ? 1 : 0;
