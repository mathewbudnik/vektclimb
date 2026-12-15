// The kit2 agent's mocked app (glass swarm wave 2): a Chromium page on the vite server with the API answered by route
// interception, signed in or out, the switch on or off. The data is all-capture.mjs's (the e2e Silver Street fixture,
// a profile, projects, a climb page with a comment); the setter side is setter-a-mock.mjs's.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { installSetterApi } from './setter-a-mock.mjs';

export const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-kit2';
export const need = createRequire(`${ROOT}/package.json`);
const PORT = process.env.PORT ?? '5407';
export const BASE = `http://localhost:${PORT}`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
export const SST = JSON.parse(SST_TEXT);
const WALL = new Map(SST.walls.map((w) => [w.id, w.name]));
const NOW = Date.UTC(2026, 11, 14, 22);
const DAY = 86_400_000;
const dayIn = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
export const graded = SST.climbs.filter((c) => /^V\d+$/.test(c.grade ?? '') && /^#[0-9a-f]{6}$/i.test(c.holdColor));
const ME = { id: 'u-me', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const PROFILE = { level: 7, xp: 4420, xpToNext: 480, wallMap: true, styles: { SLAB: 27, CRIMP: 12, OVERHANG: 41 }, titles: ['SLAB II'], banners: [], faNames: [], faRights: [], history: [] };
const WEEKS = { goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: [] };
const PROJECTS = { open: graded.slice(10, 13).map((c, i) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: WALL.get(c.wallId), grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 3 + i, sentOnTry: null, sentAt: null, createdAt: 1 })), sent: [], tries: 9 };
export const CLIMB = graded[0];
const climbPage = (id) => {
  const c = SST.climbs.find((x) => x.id === id) ?? CLIMB;
  return {
    id, gymSlug: 'sst', wallId: c.wallId, wallName: WALL.get(c.wallId), grade: c.grade, gradeNumeric: c.gradeNumeric, kind: 'boulder', holdColor: c.holdColor, holdColor2: c.holdColor2,
    setDate: SST.walls.find((w) => w.id === c.wallId)?.setStartedAt ?? null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 12, recentSenders: [], youSent: false, youProject: false, live: true,
    rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null }, crowdStars: { average: 4.2, count: 18 },
  };
};
const COMMENTS = { items: [{ id: 'k1', author: { userId: 'u2', name: 'Ana', ink: null, grade: null, followable: true, following: false }, body: 'Left hand on the sloper first, then the rest goes.', at: NOW - 3 * 3.6e6, own: false }], total: 1, nextCursor: null };
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

/** The climber API, answered in the page. Anything not mocked answers 404 (the newest route is tried first). */
export async function installApi(page, { signedIn = true } = {}) {
  await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
  await page.route('**/api/gyms/sst', (r) => json(r, SST_TEXT));
  await page.route('**/api/gyms/memorial', (r) => json(r, fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/memorial-gym.json`, 'utf8')));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: NOW }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date(NOW - 7 * DAY).toISOString(), climbs: {} }));
  await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
  await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/profile', (r) => json(r, PROFILE));
  await page.route('**/api/me/weeks', (r) => json(r, WEEKS));
  await page.route('**/api/me/projects', (r) => json(r, PROJECTS));
  await page.route('**/api/me/lists', (r) => json(r, { lists: [] }));
  await page.route('**/api/me/lists?*', (r) => json(r, { lists: [] }));
  await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 2 }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: graded.slice(0, 5).map((c) => c.id), flashedIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/me/following', (r) => json(r, { people: [{ userId: 'u3', name: 'Lena' }] }));
  await page.route('**/api/me/imports', (r) => json(r, { imports: [] }));
  await page.route('**/api/blocks', (r) => json(r, { blocked: [] }));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: dayIn(NOW) }));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/auth/get-session', (r) => json(r, signedIn ? { session: { id: 's' }, user: { id: 'u-me', email: 'climber@example.com', name: 'Mathew' } } : null));
  await page.route('**/api/auth/providers', (r) => json(r, { google: true, magicLink: false, preview: false, apple: false, emailOtp: true, devSignIn: false }));
  await page.route('**/api/setter/me', (r) => json(r, { error: 'unauthorized' }, 401));
  await page.route('**/api/push/key', (r) => json(r, { publicKey: null }));
  await page.route('**/api/climbs/*', (r) => json(r, climbPage(new URL(r.request().url()).pathname.split('/').pop())));
  await page.route('**/api/climbs/*/comments', (r) => json(r, COMMENTS));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
}

/** A browser with GPU raster (glass looks wrong without it), and a page factory on it. `errors` collects console errors. */
export async function launch() {
  const pw = need(`${ROOT}/node_modules/playwright`);
  const browser = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  const errors = [];
  async function open(url, { mapFirst = true, setter = false, signedIn = true, wide = false, touch = false } = {}) {
    const ctx = await browser.newContext(wide ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: touch });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
    await page.addInitScript(
      ({ on, signedIn }) => {
        if (signedIn) localStorage.setItem('vekt.gym', 'sst');
        if (signedIn) localStorage.setItem('vekt.welcomed', '1');
        localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
        if (on) localStorage.setItem('vekt.mapfirst', '1');
        else localStorage.removeItem('vekt.mapfirst');
      },
      { on: mapFirst, signedIn },
    );
    if (setter) await installSetterApi(page, []);
    else await installApi(page, { signedIn });
    await page.goto(`${BASE}${url}`);
    await page.evaluate(() => document.fonts.ready);
    return { ctx, page };
  }
  return { browser, open, errors };
}

/** A JPEG under 400 KB. */
export async function jpeg(page, file) {
  for (const quality of [82, 72, 62]) {
    await page.screenshot({ path: file, type: 'jpeg', quality });
    if (fs.statSync(file).size < 400 * 1024) break;
  }
  return Math.round(fs.statSync(file).size / 1024);
}
