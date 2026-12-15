// Stills and a click-through for the account agent's screens (glass swarm, 2026-12-14): the settings and inbox sheets
// over a still of the real map, and the real welcome, onboarding, agree, legal, not-found and admin pages. Chromium with
// GPU raster, 390x844 at DPR 2, the API mocked in the page (layers.mjs in .claude/worktrees/map-port did the same).
// node account-shots.mjs [names...]; PORT=5305; PNGs go to $OUT (default the scratchpad). Fails on any console error.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-account';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5305';
const OUT = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/account-shots';
fs.mkdirSync(OUT, { recursive: true });
const BASE = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const mem = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/memorial-gym.json`, 'utf8');
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

const T = Date.now();
const ME = {
  id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true },
  kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null }, ink: 'aqua', body: { heightCm: 178, reachCm: 183 },
};
const person = (userId, name, ink) => ({ userId, name, ink, grade: 'V5', followable: true, following: true });
const INBOX = {
  unread: 3,
  items: [
    { id: 'c1', kind: 'comment', at: T - 6 * 60e3, title: 'Lena commented on your session', detail: 'That Pearl finish is so good. Heel hook?', href: '/session/u1%3Asst%3A2026-12-14' },
    { id: 'f1', kind: 'follow', at: T - 40 * 60e3, title: 'Sam started following you', detail: null, href: '/climber/u2' },
    { id: 'w1', kind: 'wall_taken', at: T - 2 * 3.6e6, title: 'Ana took Comp Wall 15', detail: '2 more sends take it back', href: '/?gym=sst', cta: 'Take it back' },
    { id: 'r1', kind: 'respect', at: T - 26 * 3.6e6, title: 'Lena gave your V5 respect', detail: 'Hummingbird, yesterday', href: '/session/u1%3Asst%3A2026-12-13' },
    { id: 's1', kind: 'new_set', at: T - 2 * 86.4e6, title: 'New set on Pearl', detail: '6 climbs, V1 to V7', href: '/?gym=sst' },
    { id: 'p1', kind: 'reply', at: T - 3 * 86.4e6, title: 'Jo commented after you on a V4', detail: 'Left hand pinch, then trust the smear.', href: '/climb/c-arch-1' },
    { id: 'l1', kind: 'league_week', at: T - 4 * 86.4e6, title: 'Week ended: you finished 3rd', detail: null, href: '/stack?gym=sst' },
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

const errors = [];
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

/** A page with the API mocked. `me` null = signed out. */
async function open(url, { me = ME, inbox = INBOX, gym = 'sst', welcomed = true, setter = false, w = 390, h = 844 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript(
    ({ g, welcomed }) => {
      if (g) localStorage.setItem('vekt.gym', g);
      if (welcomed) localStorage.setItem('vekt.welcomed', '1');
      localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    },
    { g: gym, welcomed },
  );
  const bg = `${OUT}/bg.png`;
  if (fs.existsSync(bg)) await page.route('**/__account-bg.png', (r) => r.fulfill({ contentType: 'image/png', body: fs.readFileSync(bg) }));
  await page.route('**/api/gyms/sst', (r) => json(r, sst));
  await page.route('**/api/gyms/memorial', (r) => json(r, mem));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date().toISOString(), climbs: {} }));
  await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
  await page.route('**/api/me/projects', (r) => json(r, { open: [], sent: [], tries: 0 }));
  await page.route('**/api/me?gym=*', (r) => (me ? json(r, me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [], flashedIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/me/inbox?*', (r) => (me ? json(r, inbox) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/inbox/seen', (r) => json(r, { ok: true }));
  await page.route('**/api/me/following', (r) => json(r, { people: [{ userId: 'u3', name: 'Lena' }, { userId: 'u2', name: 'Sam' }] }));
  await page.route('**/api/blocks', (r) => json(r, { blocked: [{ userId: 'u7', displayName: 'Kai' }] }));
  await page.route('**/api/me/imports', (r) => json(r, { imports: [] }));
  await page.route('**/api/sessions/**', (r) => json(r, SESSION));
  await page.route('**/api/auth/get-session', (r) => (me ? json(r, { session: { id: 's' }, user: { id: 'u1', email: 'climber@example.com', name: 'Mathew' } }) : json(r, null)));
  await page.route('**/api/auth/providers', (r) => json(r, { google: true, magicLink: false, preview: false, apple: false, emailOtp: true, devSignIn: false }));
  await page.route('**/api/setter/me', (r) => (setter ? json(r, { email: 'climber@example.com', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] }) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/push/key', (r) => json(r, { publicKey: null }));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.goto(`${BASE}${url}`);
  return { ctx, page };
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const sheet = (page) => page.locator('[data-sheet]');
const row = (page, title) => sheet(page).locator('button', { hasText: title }).first();
/** A poster step fits the screen: its scroller has nothing to scroll. */
const fits = async (page, name) => {
  const over = await page.locator('[data-onboarding] > div.overflow-y-auto').evaluate((el) => el.scrollHeight - el.clientHeight);
  if (over > 1) errors.push(`${name}: the step scrolls by ${over}px`);
};
const ready = async (page) => {
  await page.waitForSelector('[data-sheet]');
  await sleep(900);
};

const shots = {
  // The real map at rest (switch on), the still the sheets sit over.
  bg: async () => {
    const { ctx, page } = await open('/?mapfirst=1');
    await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
    await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 }).catch(() => {});
    await sleep(2200);
    await page.screenshot({ path: `${OUT}/bg.png` });
    await ctx.close();
  },
  settings: async () => {
    const { ctx, page } = await open('/lab/preview/account?s=settings&bg=1', { setter: true });
    await ready(page);
    // you-sheet.spec.ts asserts these in the Account group once /settings is this sheet (the shell merge).
    for (const [what, el] of [['Your ink', page.locator('[data-settings-account]').getByText('Your ink')], ['Setter tools', page.locator('[data-settings-account] [data-setter-entry]')]]) {
      if (!(await el.isVisible())) errors.push(`settings: ${what} is not in the Account group`);
    }
    await shot(page, 'settings-top');
    // Scrolled: the sheet's own scroll box.
    await page.locator('[data-sheet] .overflow-y-auto').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await sleep(500);
    await shot(page, 'settings-scrolled');
    await page.locator('[data-sheet] .overflow-y-auto').evaluate((el) => el.scrollTo({ top: 0 }));
    // Click-through: push Name, back; switch the name off; push Notifications; push Ink and pick one.
    await row(page, 'Name').click();
    await sleep(600);
    if (!(await page.getByRole('textbox', { name: 'Display name' }).isVisible())) errors.push('settings: Name page did not open');
    await shot(page, 'settings-name');
    await page.route('**/api/me/profile', (r) => json(r, { ok: true }));
    await page.getByRole('textbox', { name: 'Display name' }).fill('Mat B');
    await page.getByRole('button', { name: 'Save' }).click();
    await page.locator('[data-name-status]', { hasText: 'Saved' }).waitFor({ timeout: 4000 }).catch(() => errors.push('settings: name save did not say Saved'));
    await page.getByRole('button', { name: 'Back' }).click();
    await sleep(600);
    const sw = page.getByRole('switch', { name: 'Show my name to everyone' });
    await page.route('**/api/me/privacy', (r) => json(r, { ok: true }));
    await sw.click();
    await sleep(400);
    if ((await sw.getAttribute('aria-checked')) !== 'false') errors.push('settings: name switch did not turn off');
    await row(page, 'Your ink').click();
    await sleep(600);
    await page.route('**/api/me/ink', (r) => json(r, { ok: true }));
    await page.locator('[data-ink="pink"] button').click();
    await sleep(500);
    if ((await page.locator('[data-ink="pink"] button').getAttribute('aria-pressed')) !== 'true') errors.push('settings: ink pick did not check');
    await shot(page, 'settings-ink');
    await page.getByRole('button', { name: 'Back' }).click();
    await sleep(500);
    await row(page, 'Push notifications').click();
    await sleep(700);
    await shot(page, 'settings-notifications');
    await page.getByRole('button', { name: 'Back' }).click();
    await sleep(500);
    await row(page, 'Privacy Policy').click();
    await sleep(700);
    const top = await page.locator('[data-sheet] .overflow-y-auto').evaluate((el) => el.scrollTop);
    if (top !== 0) errors.push(`settings: Privacy Policy opened scrolled to ${top}`);
    await shot(page, 'settings-privacy');
    await page.getByRole('button', { name: 'Back' }).click();
    await sleep(500);
    await row(page, 'Delete account').click();
    await sleep(800);
    await shot(page, 'settings-delete');
    // Escape on a pushed page goes back a page, not out of the sheet. A listener on window stands in for the sheet host
    // (mapfirst/SheetHost.tsx): it must see the key already handled, or the host would close the sheet as well.
    await page.evaluate(() => {
      window.__esc = [];
      window.addEventListener('keydown', (e) => e.key === 'Escape' && window.__esc.push(e.defaultPrevented));
    });
    await page.keyboard.press('Escape');
    await sleep(600);
    if (!(await row(page, 'Name').isVisible())) errors.push('settings: Escape on Delete did not go back to the list');
    if (await page.locator('[data-account-closed]').count()) errors.push('settings: Escape on a pushed page closed the sheet');
    if ((await page.evaluate(() => window.__esc.at(-1))) !== true) errors.push('settings: the host would not see Escape as handled');
    // An open menu (GlassMenu's data-menu-scrim) or zone card (data-zone-card) takes Escape first: the sheet stays on
    // its page and does not use the key.
    await row(page, 'Name').click();
    await sleep(600);
    for (const attr of ['data-menu-scrim', 'data-zone-card']) {
      await page.evaluate((a) => {
        const el = document.createElement('div');
        el.id = 'escape-stand-in';
        el.setAttribute(a, '');
        document.body.append(el);
      }, attr);
      await page.keyboard.press('Escape');
      await sleep(400);
      if (!(await page.getByRole('textbox', { name: 'Display name' }).isVisible())) errors.push(`settings: Escape with ${attr} open left the Name page`);
      if ((await page.evaluate(() => window.__esc.at(-1))) !== false) errors.push(`settings: Escape with ${attr} open was taken by the sheet`);
      await page.evaluate(() => document.getElementById('escape-stand-in').remove());
    }
    await page.keyboard.press('Escape');
    await sleep(600);
    if (!(await row(page, 'Name').isVisible())) errors.push('settings: Escape after the menu closed did not go back to the list');
    await page.getByRole('button', { name: 'Close' }).click();
    await sleep(700);
    if (!(await page.locator('[data-account-closed]').count())) errors.push('settings: Close did not close the sheet');
    await ctx.close();
  },
  // Staff with no climber profile yet (you-sheet.spec.ts): Setter tools and Sign out stay in Account.
  'settings-unfinished': async () => {
    const { ctx, page } = await open('/lab/preview/account?s=settings&bg=1', { me: { ...ME, profileComplete: false, birthYear: null }, setter: true });
    await ready(page);
    if (!(await page.locator('[data-settings-account] [data-setter-entry]').isVisible())) errors.push('settings-unfinished: no Setter tools in Account');
    if (!(await page.getByRole('button', { name: 'Sign out' }).isVisible())) errors.push('settings-unfinished: no Sign out');
    await ctx.close();
  },
  'settings-signed-out': async () => {
    const { ctx, page } = await open('/lab/preview/account?s=settings&bg=1', { me: null });
    await ready(page);
    await shot(page, 'settings-signed-out');
    await ctx.close();
  },
  inbox: async () => {
    const { ctx, page } = await open('/lab/preview/account?s=inbox&bg=1');
    await ready(page);
    await shot(page, 'inbox-unread');
    await sheet(page).locator('[data-inbox-item="comment"]').click();
    await page.waitForSelector('[data-thread-comment]');
    await sleep(700);
    await shot(page, 'inbox-thread');
    await page.route('**/api/sessions/**/comments', (r) =>
      r.request().method() === 'POST'
        ? json(r, { id: 'k9', author: person('u1', 'Mathew', 'aqua'), body: r.request().postDataJSON().body, at: Date.now(), own: true })
        : r.fallback(),
    );
    await sheet(page).getByRole('textbox').fill('Heel hook, then a big move left.');
    await sheet(page).getByRole('button', { name: 'Post' }).click();
    await sheet(page).getByText('Heel hook, then a big move left.').waitFor({ timeout: 4000 }).catch(() => errors.push('inbox: posted reply did not show'));
    await sleep(400);
    await shot(page, 'inbox-thread-posted');
    await page.getByRole('button', { name: 'Back' }).click();
    await sleep(600);
    if ((await sheet(page).locator('[data-inbox-item]').count()) !== INBOX.items.length) errors.push('inbox: list did not come back after Back');
    await sheet(page).locator('[data-inbox-item="comment"]').click();
    await page.waitForSelector('[data-thread-comment]');
    await sleep(500);
    await page.keyboard.press('Escape');
    await sleep(600);
    if ((await sheet(page).locator('[data-inbox-item]').count()) !== INBOX.items.length) errors.push('inbox: Escape in a thread did not go back to the list');
    await page.keyboard.press('Escape');
    await sleep(600);
    if (!(await page.locator('[data-account-closed]').count())) errors.push('inbox: Escape at the list did not close the sheet');
    await ctx.close();
  },
  'inbox-empty': async () => {
    const { ctx, page } = await open('/lab/preview/account?s=inbox&bg=1', { inbox: { unread: 0, items: [] } });
    await ready(page);
    await shot(page, 'inbox-empty');
    await ctx.close();
  },
  welcome: async () => {
    const { ctx, page } = await open('/welcome', { me: null, welcomed: false, gym: null });
    await page.waitForSelector('[data-welcome]');
    await sleep(1200);
    await shot(page, 'welcome');
    await ctx.close();
  },
  'onboarding-gym': async () => {
    const { ctx, page } = await open('/onboarding', { me: null, gym: null });
    await page.getByRole('button', { name: 'Silver Street', exact: true }).waitFor();
    await sleep(900);
    await fits(page, 'onboarding-gym');
    await shot(page, 'onboarding-gym');
    await page.getByRole('button', { name: 'Silver Street', exact: true }).click();
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
    await sleep(900);
    await shot(page, 'onboarding-signin');
    await ctx.close();
  },
  'onboarding-profile': async () => {
    const { ctx, page } = await open('/onboarding', { me: { ...ME, displayName: '', birthYear: null, profileComplete: false, termsAccepted: false } });
    await page.getByRole('heading', { name: 'Profile' }).waitFor();
    await sleep(900);
    await shot(page, 'onboarding-profile');
    await ctx.close();
  },
  'onboarding-howto': async () => {
    const { ctx, page } = await open('/onboarding');
    await page.getByRole('heading', { name: 'Log your sends' }).waitFor();
    await sleep(900);
    await fits(page, 'onboarding-howto');
    await shot(page, 'onboarding-howto');
    await ctx.close();
  },
  'settings-signout': async () => {
    const { ctx, page } = await open('/lab/preview/account?s=settings&bg=1');
    await ready(page);
    let signedIn = true;
    await page.route('**/api/auth/sign-out', (r) => ((signedIn = false), json(r, { success: true })));
    await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
    // Signing out posts sign-out, refreshes who is signed in and closes the sheet.
    await row(page, 'Sign out').click();
    await page.locator('[data-account-closed]').waitFor({ timeout: 5000 }).catch(() => errors.push('settings: Sign out did not close the sheet'));
    if (signedIn) errors.push('settings: Sign out did not post sign-out');
    await ctx.close();
  },
  'onboarding-howto-23': async () => {
    const { ctx, page } = await open('/onboarding');
    await page.getByRole('heading', { name: 'Log your sends' }).waitFor();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('heading', { name: 'Take walls' }).waitFor();
    await sleep(900);
    await fits(page, 'onboarding-howto-2');
    await shot(page, 'onboarding-howto-2');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('heading', { name: 'Play every week' }).waitFor();
    await sleep(900);
    await fits(page, 'onboarding-howto-3');
    await shot(page, 'onboarding-howto-3');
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
    await shot(page, 'onboarding-code');
    await ctx.close();
  },
  'delete-page': async () => {
    const { ctx, page } = await open('/settings/delete');
    await page.getByRole('heading', { name: 'Delete account' }).waitFor();
    await sleep(800);
    await shot(page, 'delete-page');
    await ctx.close();
  },
  'privacy-end': async () => {
    const { ctx, page } = await open('/privacy');
    await page.getByRole('heading', { name: 'What VEKT stores' }).waitFor();
    await sleep(500);
    await page.locator('[data-plain-page] > div').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await sleep(600);
    // The last line of the page must clear the old shell's floating tab bar.
    const gap = await page.evaluate(() => {
      const els = [...document.querySelectorAll('[data-plain-page] p, [data-plain-page] li, [data-plain-page] a')];
      const last = els.at(-1)?.getBoundingClientRect();
      const tabs = document.querySelector('.vekt-shell-tabs')?.getBoundingClientRect();
      return last && tabs ? tabs.top - last.bottom : null;
    });
    if (gap !== null && gap < 0) errors.push(`privacy: the last line sits ${-gap}px under the tab bar`);
    console.log('privacy end: gap to tab bar', gap);
    await shot(page, 'privacy-end');
    await ctx.close();
  },
  desktop: async () => {
    for (const [url, opts, name, ready] of [
      ['/welcome', { me: null, welcomed: false, gym: null }, 'desktop-welcome', '[data-welcome]'],
      ['/onboarding', { me: null, gym: null }, 'desktop-onboarding-gym', '[data-onboarding]'],
      ['/onboarding', { me: { ...ME, displayName: '', birthYear: null, profileComplete: false, termsAccepted: false } }, 'desktop-onboarding-profile', '[data-onboarding]'],
      ['/privacy', {}, 'desktop-privacy', '[data-plain-page]'],
    ]) {
      const { ctx, page } = await open(url, { ...opts, w: 1280, h: 800 });
      await page.waitForSelector(ready);
      await sleep(1100);
      await shot(page, name);
      await ctx.close();
    }
  },
  agree: async () => {
    const { ctx, page } = await open('/agree', { me: { ...ME, termsAccepted: false } });
    await page.getByRole('heading', { name: 'New terms' }).waitFor();
    await sleep(900);
    await shot(page, 'agree');
    await ctx.close();
  },
  privacy: async () => {
    const { ctx, page } = await open('/privacy');
    await page.getByRole('heading', { name: 'What VEKT stores' }).waitFor();
    await sleep(700);
    await shot(page, 'privacy');
    await ctx.close();
  },
  'not-found': async () => {
    const { ctx, page } = await open('/no-such-page');
    await page.getByRole('heading', { name: 'Not found' }).waitFor();
    await sleep(700);
    await shot(page, 'not-found');
    await ctx.close();
  },
  admin: async () => {
    const { ctx, page } = await open('/admin/reports');
    await page.route('**/api/admin/reports', (r) =>
      json(r, {
        items: [
          { targetType: 'player', targetId: 'u9', label: 'Rude Name 42', held: true, reports: [{ reason: 'harassment', note: 'Name is an insult.', at: T - 3.6e6 }] },
          { targetType: 'missing_climb', targetId: 'w1', label: 'The Arch, SST', held: false, reports: [{ reason: 'missing_climb', note: 'Purple V3 on the left is not in the app.', at: T - 7.2e6 }] },
        ],
      }),
    );
    await page.reload();
    await page.getByText('Rude Name 42').waitFor();
    await sleep(700);
    await shot(page, 'admin');
    await ctx.close();
  },
  restore: async () => {
    const { ctx, page } = await open('/restore', { me: { ...ME, deletedAt: T - 86.4e6 } });
    await page.getByRole('heading', { name: 'Restore your account?' }).waitFor();
    await sleep(700);
    await shot(page, 'restore');
    await ctx.close();
  },
};

const want = process.argv.slice(2);
for (const [name, run] of Object.entries(shots)) {
  if (want.length && !want.includes(name)) continue;
  try {
    await run();
    console.log(name, 'ok');
  } catch (e) {
    errors.push(`${name}: ${e.message.split('\n')[0]}`);
    console.log(name, 'FAILED', e.message.split('\n')[0]);
  }
}
await b.close();
console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'console clean, click-through passed');
process.exitCode = errors.length ? 1 : 0;
