// Audit stills for the front door group (welcome, onboarding, legal, restore, link-kaya, signed-out secondary
// screens, the shell's frame, the gym question, the push ask, the log-queue banner). Read-only: mocks only.
//   RALPH_SERVER=external RALPH_PORT=5401 node scripts/ralph/capture.mjs docs/ralph/capture/audit-front-door.mjs [names...]
export const id = 'audit-front-door';

const ME_RE = /\/api\/me(\?.*)?$/;
const SST_POS = { latitude: 29.7712244, longitude: -95.3774621 };
const ARCH = 'sst-w4497';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Live-like sign-in: Google on the web, nothing else (docs/STATUS.md: apple and emailOtp off). */
const LIVE = { google: true, magicLink: false, preview: false, apple: false, emailOtp: false, devSignIn: false };

/** First-visit storage: no gym remembered (and optionally the poster already shown). */
const firstVisit = (welcomed) => (page) =>
  page.addInitScript((w) => {
    localStorage.removeItem('vekt.gym');
    localStorage.removeItem('vekt.gymAsked');
    if (w) localStorage.setItem('vekt.welcomed', '1');
    else localStorage.removeItem('vekt.welcomed');
  }, welcomed);
const welcomed = (page) => page.addInitScript(() => localStorage.setItem('vekt.welcomed', '1'));

/** Overrides /api/me (the harness's regex; the app calls /api/me?gym=sst). */
const meAs = (page, json, body, status = 200, delayMs = 0) =>
  page.route(ME_RE, async (r) => {
    if (delayMs) await sleep(delayMs);
    return json(r, body, status);
  });

/**
 * One probe per still: controls under 44 px, text under 12 px, unnamed controls, low text contrast, heading weights
 * and whether Bricolage loaded. Prints to the harness's stdout; hints only, checked against the stills.
 */
async function probe(page, label) {
  const vp = page.viewportSize();
  const out = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rgba = (css) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const lum = ([r, g, b]) => {
      const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return false;
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
      return true;
    };
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    // The background a piece of text sits on: composite every ancestor's background colour; null over images, glass or gradients.
    const bgOf = (el) => {
      const layers = [];
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.backgroundImage !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none')) return null;
        const c = rgba(cs.backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] >= 1) break;
      }
      let out = [18, 18, 20];
      for (const c of layers.reverse()) out = out.map((v, i) => v * (1 - c[3]) + c[i] * c[3]);
      return out;
    };
    const controls = [...document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="radio"], [role="switch"], [role="tab"], [role="menuitem"]')].filter(visible);
    const small = [];
    const unnamed = [];
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline';
      if ((r.height < 44 || r.width < 44) && !(el.type === 'checkbox' || el.type === 'radio'))
        small.push(`${el.tagName.toLowerCase()}${inline ? '(inline)' : ''} "${name(el)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (!name(el) && !el.getAttribute('aria-labelledby') && !(el.labels && el.labels.length)) unnamed.push(`${el.tagName.toLowerCase()} ${el.className.toString().slice(0, 40)}`);
    }
    const tiny = new Set();
    const lowContrast = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const text = t.textContent.trim();
      if (!text) continue;
      const el = t.parentElement;
      if (!el || !visible(el) || el.closest('[aria-hidden="true"]')) continue;
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      if (size < 12) tiny.add(`"${text.slice(0, 30)}" ${size}px`);
      const bg = bgOf(el);
      if (!bg) continue;
      let op = 1;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity);
      const fg = rgba(cs.color);
      const a = fg[3] * op;
      const mixed = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
      const cr = ratio(mixed, bg);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      if (cr < (large ? 3 : 4.5)) lowContrast.add(`"${text.slice(0, 30)}" ${cr.toFixed(2)}:1 (${size}px)`);
    }
    const heads = [...document.querySelectorAll('h1, h2, h3')].filter(visible).map((h) => {
      const cs = getComputedStyle(h);
      return `${h.tagName.toLowerCase()} "${h.textContent.trim().slice(0, 30)}" ${cs.fontSize}/${cs.fontWeight}`;
    });
    const font = getComputedStyle(document.body).fontFamily.slice(0, 40);
    const bricolage = document.fonts.check('600 16px "Bricolage Grotesque"');
    return { small, unnamed, tiny: [...tiny], lowContrast: [...lowContrast], heads, font, bricolage, url: location.pathname + location.search };
  });
  const lines = [`[probe ${label}@${vp.width}] ${out.url} font=${out.font} bricolage=${out.bricolage}`];
  if (out.heads.length) lines.push(`  heads: ${out.heads.join(' | ')}`);
  if (out.small.length) lines.push(`  under 44px: ${out.small.join(' | ')}`);
  if (out.unnamed.length) lines.push(`  unnamed: ${out.unnamed.join(' | ')}`);
  if (out.tiny.length) lines.push(`  under 12px: ${out.tiny.join(' | ')}`);
  if (out.lowContrast.length) lines.push(`  low contrast: ${out.lowContrast.join(' | ')}`);
  console.log(lines.join('\n'));
}

/** Scrolls the Frame's scrolling body (or the window) down by `by` px. */
const scrollBody = (page, by) =>
  page.evaluate((y) => {
    const boxes = [...document.querySelectorAll('section > div')].filter((d) => d.scrollHeight > d.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(d).overflowY));
    const inner = [...document.querySelectorAll('div')].filter((d) => d.scrollHeight > d.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(d).overflowY));
    const box = boxes[0] ?? inner[0];
    if (box) box.scrollTop += y;
    else window.scrollBy(0, y);
  }, by);

/** Adds two sends to the offline LOG queue (IndexedDB vekt-log / sends), then reloads so the queue is read on load. */
async function seedQueue(page, userId) {
  await page.evaluate(
    (uid) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('vekt-log', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('sends', { autoIncrement: true }).createIndex('clientId', 'clientId', { unique: true });
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const d = req.result;
          const tx = d.transaction('sends', 'readwrite');
          const now = Date.now();
          ['sst-c1', 'sst-c2'].forEach((climbId, i) =>
            tx.objectStore('sends').put({ clientId: `seed-${i}-${now}`, climbId, isFlash: i === 1, isRepeat: false, tappedAt: now - 60_000, geo: null, gym: 'sst', userId: uid, geoPending: false, queuedAt: now - 60_000 }),
          );
          tx.oncomplete = () => (d.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    userId,
  );
  await page.reload({ waitUntil: 'load' });
  await sleep(2000);
}

/** The e2e suite's fake push stack (apps/web/e2e/notifications.spec.ts): permission asked and granted, subscribe in memory. */
const fakePushBrowser = (page) =>
  page.addInitScript(() => {
    let current = 'default';
    let subscription = null;
    const make = () => ({ endpoint: 'https://push.example/abc', toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } }), unsubscribe: async () => ((subscription = null), true) });
    const registration = { pushManager: { subscribe: async () => (subscription = make()), getSubscription: async () => subscription } };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => registration, ready: Promise.resolve(registration), getRegistration: async () => registration, addEventListener() {}, removeEventListener() {} } });
    class FakeNotification {
      static get permission() {
        return current;
      }
      static async requestPermission() {
        if (current === 'default') current = 'granted';
        return current;
      }
    }
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: FakeNotification });
    if (typeof window.PushManager === 'undefined') Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} });
    localStorage.removeItem('vekt.pushAsk');
  });

/** The map with a /api/log that accepts every send, and the calls the tick moment makes (notifications.spec.ts serveLog). */
async function serveLog(page, json, ME, { subscribeFails = false } = {}) {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation(SST_POS);
  await meAs(page, json, { ...ME, tier: { tier: 'BASE', provisional: true } });
  await page.route('**/api/push/key', (r) => json(r, { publicKey: 'BAECAwQ' }));
  await page.route('**/api/push/subscribe', (r) => (subscribeFails ? json(r, { error: 'boom' }, 500) : json(r, { ok: true })));
  await page.route('**/api/gyms/sst/league*', (r) => json(r, { gym: 'sst', week: 'this', floor: 0, floors: ['Bronze', 'Silver'], up: 0, down: 0, endsAt: Date.now() + 86_400_000, rows: [], me: null, lastResult: null }));
  await page.route('**/api/recap', (r) => json(r, { items: [] }));
  await page.route('**/api/replay**', (r) => json(r, { events: [] }));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  await page.route('**/api/reports/mine', (r) => json(r, { items: [] }));
  await page.route('**/api/blocks', (r) => json(r, { blocked: [] }));
  await page.route('**/api/me/inbox?gym=*', (r) => json(r, { items: [], unread: 0 }));
  await page.route('**/api/me/tags?*', (r) => json(r, { climbs: {}, usual: { terrain: [], hold: [], movement: [] } }));
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON();
    return json(r, {
      accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 10 })),
      rejected: [],
      tier: { tier: 'BASE', provisional: true },
    });
  });
}

/** Opens the Arch from ?wall=, marks one climb, logs it, waits for the tick moment and presses Continue. */
async function logAndContinue(page) {
  const sheet = page.locator('[role="dialog"]').filter({ has: page.getByRole('heading', { name: 'Arch' }) });
  await sheet.waitFor({ timeout: 10_000 });
  await sheet.locator('button[data-state="idle"]:not([aria-label*="ungraded"])').first().click();
  await sleep(300);
  await sheet.getByRole('button', { name: /^log/i }).click();
  const moment = page.locator('[data-tick-moment]');
  await moment.getByRole('button', { name: 'Continue' }).waitFor({ timeout: 8000 });
  await moment.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('dialog', { name: 'Get told when someone takes your wall' }).waitFor({ timeout: 8000 });
}

const incomplete = (ME) => ({ ...ME, displayName: '', birthYear: null, profileComplete: false, termsAccepted: false });

export const shots = [
  // ---------------------------------------------------------------- the front door
  { name: 'welcome', url: '/welcome', signedIn: false, waitFor: '[data-welcome]', act: (p) => probe(p, 'welcome') },
  {
    name: 'front-door-new-visitor',
    url: '/',
    signedIn: false,
    routes: async (page) => firstVisit(false)(page),
    waitFor: '[data-welcome]',
    viewports: ['phone'],
    act: async (p) => console.log(`[front-door] landed on ${new URL(p.url()).pathname}`),
  },
  {
    name: 'gym-ask-signed-out',
    url: '/',
    signedIn: false,
    routes: async (page) => firstVisit(true)(page),
    waitFor: '[aria-labelledby="gym-ask"]',
    act: (p) => probe(p, 'gym-ask-signed-out'),
  },
  {
    name: 'gym-ask-signed-in',
    url: '/',
    routes: async (page, { json, ME }) => {
      await firstVisit(true)(page);
      await meAs(page, json, { ...ME, homeGym: null });
    },
    waitFor: '[aria-labelledby="gym-ask"]',
    viewports: ['phone'],
  },
  {
    name: 'gym-menu',
    url: '/',
    signedIn: false,
    routes: async (page) => welcomed(page),
    waitFor: '[data-control="gym"]',
    act: async (p) => {
      await p.locator('[data-control="gym"]').click();
      await p.locator('[data-gym-menu]').waitFor();
      await sleep(500);
      await probe(p, 'gym-menu');
    },
  },
  {
    // Where "I have an account" lands for a new visitor on a new phone (no gym remembered yet).
    name: 'welcome-account-tap',
    url: '/welcome',
    signedIn: false,
    routes: async (page, { json }) => {
      await firstVisit(false)(page);
      await page.route('**/api/auth/providers', (r) => json(r, LIVE));
    },
    waitFor: '[data-welcome]',
    viewports: ['phone'],
    act: async (p) => {
      await p.getByRole('link', { name: 'I have an account' }).click();
      await p.locator('h2').first().waitFor();
      await sleep(400);
      const head = await p.locator('h2').first().innerText();
      console.log(`[welcome-account-tap] ${new URL(p.url()).pathname} first heading "${head}"`);
    },
  },
  {
    // Keyboard check of the first-run gym question: where focus starts, whether Tab stays inside, whether Escape closes it.
    name: 'gym-ask-keys',
    url: '/',
    signedIn: false,
    routes: async (page) => firstVisit(true)(page),
    waitFor: '[aria-labelledby="gym-ask"]',
    viewports: ['phone'],
    act: async (p) => {
      const where = () =>
        p.evaluate(() => {
          const a = document.activeElement;
          const inDialog = !!a?.closest('[aria-labelledby="gym-ask"]');
          return `${a?.tagName.toLowerCase()} "${(a?.textContent ?? '').trim().slice(0, 30)}" inDialog=${inDialog}`;
        });
      console.log(`[gym-ask-keys] on open: ${await where()}`);
      for (let i = 1; i <= 4; i++) {
        await p.keyboard.press('Tab');
        console.log(`[gym-ask-keys] after Tab ${i}: ${await where()}`);
      }
      await p.keyboard.press('Escape');
      await sleep(300);
      const open = await p.locator('[aria-labelledby="gym-ask"]').isVisible();
      console.log(`[gym-ask-keys] after Escape the question is ${open ? 'still open' : 'closed'}`);
    },
  },

  // ---------------------------------------------------------------- onboarding
  {
    name: 'onb-gym',
    url: '/onboarding',
    signedIn: false,
    routes: async (page, { json }) => {
      await firstVisit(false)(page);
      await page.route('**/api/auth/providers', (r) => json(r, LIVE));
    },
    waitFor: 'h2',
    act: (p) => probe(p, 'onb-gym'),
  },
  {
    name: 'onb-signin-google',
    url: '/onboarding',
    signedIn: false,
    routes: async (page, { json }) => page.route('**/api/auth/providers', (r) => json(r, LIVE)),
    waitFor: 'text=Continue with Google',
    act: (p) => probe(p, 'onb-signin-google'),
  },
  {
    name: 'onb-signin-email',
    url: '/onboarding',
    signedIn: false,
    routes: async (page, { json }) => page.route('**/api/auth/providers', (r) => json(r, { ...LIVE, emailOtp: true })),
    waitFor: 'text=Email me a code',
    act: (p) => probe(p, 'onb-signin-email'),
  },
  {
    name: 'onb-signin-code',
    url: '/onboarding',
    signedIn: false,
    routes: async (page, { json }) => {
      await page.route('**/api/auth/providers', (r) => json(r, { ...LIVE, emailOtp: true }));
      await page.route('**/api/auth/email-otp/send-verification-otp', (r) => json(r, { success: true }));
      await page.route('**/api/auth/sign-in/email-otp', (r) => json(r, { error: 'INVALID_OTP' }, 400));
    },
    waitFor: 'text=Email me a code',
    act: async (p) => {
      await p.getByLabel('Email', { exact: true }).fill('casey.climber@vekt.test');
      await p.getByRole('button', { name: 'Email me a code' }).click();
      await p.getByLabel('Code', { exact: true }).fill('123456');
      await p.getByRole('button', { name: 'Sign in' }).click();
      await sleep(600);
      await probe(p, 'onb-signin-code');
    },
  },
  {
    name: 'onb-signin-preview',
    url: '/onboarding',
    signedIn: false,
    routes: async (page, { json }) => page.route('**/api/auth/providers', (r) => json(r, { ...LIVE, google: false, preview: true })),
    waitFor: 'text=Preview sign-in, for testers with a key.',
    viewports: ['phone'],
  },
  {
    name: 'onb-signin-closed',
    url: '/onboarding',
    signedIn: false,
    routes: async (page, { json }) => page.route('**/api/auth/providers', (r) => json(r, { ...LIVE, google: false })),
    waitFor: 'text=isn’t open yet',
    act: (p) => probe(p, 'onb-signin-closed'),
  },
  {
    name: 'onb-signin-error',
    url: '/onboarding',
    signedIn: false,
    routes: async (page, { json }) => page.route('**/api/auth/providers', (r) => json(r, { error: 'boom' }, 500)),
    waitFor: 'text=Reload to try again',
    act: (p) => probe(p, 'onb-signin-error'),
  },
  {
    name: 'onb-loading',
    url: '/onboarding',
    routes: async (page, { json, ME }) => meAs(page, json, ME, 200, 8000),
    waitFor: 'text=Checking your session',
    viewports: ['phone'],
  },
  {
    name: 'onb-profile',
    url: '/onboarding',
    routes: async (page, { json, ME }) => meAs(page, json, incomplete(ME)),
    waitFor: 'form[aria-label="Profile"]',
    act: (p) => probe(p, 'onb-profile'),
  },
  {
    name: 'onb-profile-errors',
    url: '/onboarding',
    routes: async (page, { json, ME }) => meAs(page, json, incomplete(ME)),
    waitFor: 'form[aria-label="Profile"]',
    act: async (p) => {
      await p.getByLabel('Display name').fill('Moss Back');
      await p.getByLabel('Birth year').fill('1994');
      await p.getByRole('button', { name: 'Save' }).click();
      await sleep(300);
      await probe(p, 'onb-profile-errors');
    },
  },
  {
    name: 'onb-profile-save-failed',
    url: '/onboarding',
    routes: async (page, { json, ME }) => {
      await meAs(page, json, incomplete(ME));
      await page.route('**/api/me/profile', (r) => (r.request().method() === 'POST' ? json(r, { error: 'boom' }, 500) : r.fallback()));
    },
    waitFor: 'form[aria-label="Profile"]',
    viewports: ['phone'],
    act: async (p) => {
      await p.getByLabel('Display name').fill('Moss Back');
      await p.getByLabel('Birth year').fill('1994');
      await p.getByRole('checkbox').check();
      await p.getByRole('button', { name: 'Save' }).click();
      await sleep(600);
    },
  },
  {
    name: 'onb-name-reset',
    url: '/onboarding',
    routes: async (page, { json, ME }) => meAs(page, json, { ...ME, nameReset: true, displayName: '' }),
    waitFor: 'form[aria-label="Profile"]',
    act: (p) => probe(p, 'onb-name-reset'),
  },
  { name: 'onb-howto-1', url: '/onboarding', waitFor: 'text=Log your sends', act: (p) => probe(p, 'onb-howto-1') },
  {
    name: 'onb-howto-2',
    url: '/onboarding',
    waitFor: 'text=Log your sends',
    act: async (p) => {
      await p.getByRole('button', { name: 'Next' }).click();
      await sleep(400);
    },
  },
  {
    name: 'onb-howto-3',
    url: '/onboarding',
    waitFor: 'text=Log your sends',
    act: async (p) => {
      await p.getByRole('button', { name: 'Next' }).click();
      await p.getByRole('button', { name: 'Next' }).click();
      await sleep(400);
      await probe(p, 'onb-howto-3');
    },
  },
  {
    name: 'onb-howto-3-gameoff',
    url: '/onboarding',
    gameOff: true,
    waitFor: 'text=Log your sends',
    viewports: ['phone'],
    act: async (p) => {
      await p.getByRole('button', { name: 'Next' }).click();
      await p.getByRole('button', { name: 'Next' }).click();
      await sleep(400);
    },
  },

  // ---------------------------------------------------------------- legal, agree, restore, kaya
  { name: 'privacy', url: '/privacy', signedIn: false, waitFor: 'h1', act: (p) => probe(p, 'privacy') },
  {
    name: 'privacy-scrolled',
    url: '/privacy',
    signedIn: false,
    waitFor: 'h1',
    viewports: ['phone'],
    act: async (p) => {
      await scrollBody(p, 1400);
      await sleep(300);
    },
  },
  { name: 'terms', url: '/terms', signedIn: false, waitFor: 'h1', act: (p) => probe(p, 'terms') },
  {
    name: 'agree',
    url: '/agree',
    routes: async (page, { json, ME }) => meAs(page, json, { ...ME, termsAccepted: false }),
    waitFor: 'text=New terms',
    act: (p) => probe(p, 'agree'),
  },
  {
    name: 'agree-failed',
    url: '/agree',
    routes: async (page, { json, ME }) => {
      await meAs(page, json, { ...ME, termsAccepted: false });
      await page.route('**/api/me/terms', (r) => json(r, { error: 'boom' }, 500));
    },
    waitFor: 'text=New terms',
    viewports: ['phone'],
    act: async (p) => {
      await p.getByRole('button', { name: 'Agree and continue' }).click();
      await sleep(600);
    },
  },
  {
    name: 'restore',
    url: '/restore',
    routes: async (page, { json, ME }) => meAs(page, json, { ...ME, deletedAt: Date.now() - 3 * 86_400_000 }),
    waitFor: 'text=Restore your account?',
    act: (p) => probe(p, 'restore'),
  },
  {
    name: 'restore-gone',
    url: '/restore',
    routes: async (page, { json, ME }) => {
      await meAs(page, json, { ...ME, deletedAt: Date.now() - 31 * 86_400_000 });
      await page.route('**/api/me/restore', (r) => json(r, { error: 'gone' }, 410));
    },
    waitFor: 'text=Restore your account?',
    viewports: ['phone'],
    act: async (p) => {
      await p.getByRole('button', { name: 'Restore', exact: true }).click();
      await sleep(600);
    },
  },
  {
    name: 'restore-loading',
    url: '/restore',
    routes: async (page, { json, ME }) => meAs(page, json, { ...ME, deletedAt: Date.now() }, 200, 8000),
    viewports: ['phone'],
  },
  {
    name: 'deleted-elsewhere',
    url: '/feed',
    routes: async (page, { json, ME }) => meAs(page, json, { ...ME, deletedAt: Date.now() - 86_400_000 }),
    waitFor: 'text=Restore your account?',
    viewports: ['phone'],
    act: async (p) => console.log(`[deleted-elsewhere] landed on ${new URL(p.url()).pathname}`),
  },
  { name: 'link-kaya', url: '/link-kaya', signedIn: false, waitFor: 'text=Linking Kaya', act: (p) => probe(p, 'link-kaya') },
  { name: 'not-found', url: '/no-such-page', signedIn: false, waitFor: 'text=This address', act: (p) => probe(p, 'not-found') },

  // ---------------------------------------------------------------- signed-out secondary screens and the shell
  { name: 'feed-out', url: '/feed', signedIn: false, waitFor: 'h1', act: (p) => probe(p, 'feed-out') },
  { name: 'profile-out', url: '/profile', signedIn: false, waitFor: '[data-you-signed-out]', act: (p) => probe(p, 'profile-out') },
  { name: 'projects-out', url: '/projects', signedIn: false, waitFor: '[data-projects-signed-out]', act: (p) => probe(p, 'projects-out') },
  { name: 'settings-out', url: '/settings', signedIn: false, waitFor: 'text=Sign in to change', act: (p) => probe(p, 'settings-out') },
  { name: 'gym-out', url: '/gym/sst', signedIn: false, waitFor: 'text=Sign in to see', act: (p) => probe(p, 'gym-out') },
  {
    // Sign in from the Feed, then Close: where does the climber end up? The still is the screen after Close.
    name: 'close-returns',
    url: '/feed',
    signedIn: false,
    routes: async (page, { json }) => {
      await welcomed(page);
      await page.route('**/api/auth/providers', (r) => json(r, LIVE));
    },
    waitFor: 'h1',
    viewports: ['phone'],
    act: async (p) => {
      await p.getByRole('link', { name: 'Sign in' }).click();
      await p.getByRole('heading', { name: 'Sign in' }).waitFor();
      console.log(`[close-returns] after Sign in: ${new URL(p.url()).pathname}`);
      await p.getByRole('link', { name: 'Close' }).click();
      await sleep(800);
      console.log(`[close-returns] after Close: ${new URL(p.url()).pathname} (came from /feed)`);
    },
  },
  {
    name: 'feed-me-error',
    url: '/feed',
    routes: async (page, { json }) => meAs(page, json, { error: 'boom' }, 500),
    waitFor: '[role="alert"]',
    viewports: ['phone'],
  },
  {
    name: 'settings-me-error',
    url: '/settings',
    routes: async (page, { json }) => meAs(page, json, { error: 'boom' }, 500),
    waitFor: '[role="alert"]',
    viewports: ['phone'],
  },
  {
    name: 'queue-secondary',
    url: '/feed',
    signedIn: false,
    waitFor: 'h1',
    act: async (p) => {
      await seedQueue(p, 'me');
      console.log(`[queue-secondary] banners: ${await p.locator('[data-queue-banner]').count()}`);
    },
  },
  {
    name: 'queue-home',
    url: '/',
    signedIn: false,
    routes: async (page) => welcomed(page),
    waitFor: '[data-control="gym"]',
    act: async (p) => {
      await seedQueue(p, 'me');
      console.log(`[queue-home] banners: ${await p.locator('[data-queue-banner]').count()} url=${p.url()}`);
    },
  },

  // ---------------------------------------------------------------- the push ask (only after a tick moment's Continue)
  {
    name: 'push-ask',
    url: `/?gym=sst&wall=${ARCH}`,
    routes: async (page, { json, ME }) => {
      await fakePushBrowser(page);
      await serveLog(page, json, ME);
    },
    act: async (p) => {
      await logAndContinue(p);
      await sleep(500);
      await probe(p, 'push-ask');
    },
  },
  {
    name: 'push-ask-failed',
    url: `/?gym=sst&wall=${ARCH}`,
    viewports: ['phone'],
    routes: async (page, { json, ME }) => {
      await fakePushBrowser(page);
      await serveLog(page, json, ME, { subscribeFails: true });
    },
    act: async (p) => {
      await logAndContinue(p);
      await p.getByRole('button', { name: 'Turn on' }).click();
      await sleep(800);
    },
  },
];
