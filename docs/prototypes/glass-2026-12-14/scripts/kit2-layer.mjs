// The cascade-layer test for design/glass.css and design/sheet.css (glass swarm wave 2, kit2, item 4): the same
// screens captured before and after the move, compared two ways. Computed styles of every element the two files can
// reach (each glass class, a glass control's children, the lens layer, the old map HUD's track and legend) and their
// ::before and ::after, which is exact; and the pixels, against a noise floor of two runs of the same build.
// Screens: the map at rest with the dock, the gym menu open over it, the climb sheet, the You sheet, the Settings
// sheet, the setter Gym tab, the welcome page, the map with the switch off, and both maps at 1280 wide (the
// .vekt-glass-m wide-screen rule). 390x844 at DPR 2, GPU raster, the API mocked by route interception (the data and
// the setter mock are all-capture.mjs's and setter-a-mock.mjs's).
//   node kit2-layer.mjs capture <label>      needs vite on PORT (5407); writes OUT/<label>/<screen>.png and .json
//   node kit2-layer.mjs compare <a> <b>      prints what differs between two captures
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { installSetterApi } from './setter-a-mock.mjs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-kit2';
const need = createRequire(`${ROOT}/package.json`);
const PORT = process.env.PORT ?? '5407';
const BASE = `http://localhost:${PORT}`;
const OUT = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/kit2-layer';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [mode, a, b2] = process.argv.slice(2);

// ----- data (all-capture.mjs) -----
const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const SST = JSON.parse(SST_TEXT);
const WALL = new Map(SST.walls.map((w) => [w.id, w.name]));
const NOW = Date.UTC(2026, 11, 14, 22);
const DAY = 86_400_000;
const dayIn = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const graded = SST.climbs.filter((c) => /^V\d+$/.test(c.grade ?? '') && /^#[0-9a-f]{6}$/i.test(c.holdColor));
const ME = { id: 'u-me', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const PROFILE = { level: 7, xp: 4420, xpToNext: 480, wallMap: true, styles: { SLAB: 27, CRIMP: 12, OVERHANG: 41 }, titles: ['SLAB II'], banners: [], faNames: [], faRights: [], history: [] };
const WEEKS = { goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: [] };
const PROJECTS = { open: graded.slice(10, 13).map((c, i) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: WALL.get(c.wallId), grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 3 + i, sentOnTry: null, sentAt: null, createdAt: 1 })), sent: [], tries: 9 };
const CLIMB = graded[0];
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

/** The selectors glass.css and sheet.css style, and what they reach (a glass control's children). */
const REACH = `.vekt-glass, .vekt-glass-m, .vekt-glass-menu, .vekt-glass-sep, .vekt-glass-group, .vekt-glass-row, .vekt-glass-in,
  .vekt-glass-sheet, .vekt-glass-grabber, .vekt-glass-fill, [data-glass-lens], .vekt-glass > *, .vekt-glass-m > *,
  [data-map-hud] [data-map-view], [data-map-hud] [data-crew-legend]`;
/** Values that move by themselves between two loads of the same page (springs, the finger light's position). */
const MOVING = new Set(['transform', 'translate', 'scale', 'rotate', 'perspective-origin', 'transform-origin']);

async function capture(label) {
  const pw = need(`${ROOT}/node_modules/playwright`);
  const dir = `${OUT}/${label}`;
  fs.mkdirSync(dir, { recursive: true });
  const errors = [];
  const browser = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  async function open(url, { mapFirst = true, setter = false, signedIn = true, wide = false } = {}) {
    const ctx = await browser.newContext(wide ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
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
    else {
      await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
      await page.route('**/api/gyms/sst', (r) => json(r, SST_TEXT));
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
    await page.goto(`${BASE}${url}`);
    await page.evaluate(() => document.fonts.ready);
    return { ctx, page };
  }
  const mapReady = async (page) => {
    await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]', { timeout: 20000 });
    await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 10000 });
  };
  /** Every reached element's computed style and its two pseudo-elements', in document order. */
  const styles = (page) =>
    page.evaluate((sel) => {
      const dump = (cs) => Object.fromEntries([...cs].map((p) => [p, cs.getPropertyValue(p)]));
      return [...document.querySelectorAll(sel)].map((el, i) => ({
        key: `${i} ${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(/\s+/).filter((c) => c.startsWith('vekt-')).join('.')}${[...el.attributes].filter((x) => x.name.startsWith('data-') && !/pressed|state/.test(x.name)).map((x) => `[${x.name}]`).join('')}`,
        el: dump(getComputedStyle(el)),
        before: dump(getComputedStyle(el, '::before')),
        after: dump(getComputedStyle(el, '::after')),
      }));
    }, REACH);
  const save = async (page, name) => {
    await sleep(400);
    fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(await styles(page)));
    await page.screenshot({ path: `${dir}/${name}.png` });
    console.log(`${label}/${name}`);
  };
  const shots = {
    rest: async () => {
      const { ctx, page } = await open('/');
      await mapReady(page);
      await sleep(2200);
      await save(page, 'rest');
      await page.click('[data-control="gym"]');
      await page.waitForSelector('[data-gym-menu] [data-menu-row]');
      await sleep(900);
      await save(page, 'gym-menu');
      await ctx.close();
    },
    climb: async () => {
      const { ctx, page } = await open(`/climb/${CLIMB.id}`);
      await page.waitForSelector('[data-sheet="climb"] [data-grade-chip]', { timeout: 20000 });
      await sleep(2200);
      await save(page, 'climb');
      await ctx.close();
    },
    you: async () => {
      const { ctx, page } = await open('/you');
      await page.waitForSelector('[data-sheet="you"] [data-row]', { timeout: 20000 });
      await sleep(2000);
      await save(page, 'you');
      await ctx.close();
    },
    settings: async () => {
      const { ctx, page } = await open('/settings');
      await page.waitForSelector('[data-sheet="settings"]', { timeout: 20000 });
      await sleep(2000);
      await save(page, 'settings');
      await ctx.close();
    },
    setter: async () => {
      const { ctx, page } = await open('/setter/sst?view=list', { setter: true });
      await page.waitForSelector('[data-setter-tab]', { timeout: 20000 });
      await page.waitForSelector('text=Walls');
      await sleep(1800);
      await save(page, 'setter-gym');
      await ctx.close();
    },
    welcome: async () => {
      const { ctx, page } = await open('/welcome', { signedIn: false });
      await page.waitForSelector('[data-welcome]', { timeout: 20000 });
      await sleep(1800);
      await save(page, 'welcome');
      await ctx.close();
    },
    off: async () => {
      const { ctx, page } = await open('/', { mapFirst: false });
      await mapReady(page);
      await page.waitForSelector('nav[aria-label="Main"]');
      await sleep(2200);
      await save(page, 'switch-off');
      await ctx.close();
    },
    wide: async () => {
      for (const [name, on] of [['wide-rest', true], ['wide-switch-off', false]]) {
        const { ctx, page } = await open('/', { mapFirst: on, wide: true });
        await mapReady(page);
        await sleep(2200);
        await save(page, name);
        await ctx.close();
      }
    },
  };
  try {
    for (const run of Object.values(shots)) await run();
  } finally {
    await browser.close();
    console.log(errors.length ? `console errors (${errors.length}):\n${[...new Set(errors)].join('\n')}` : 'no console errors');
  }
}

/** Pixels that differ by more than 8 in any channel, and their bounding box. */
async function pixels(fileA, fileB) {
  const sharp = need('sharp');
  const [x, y] = await Promise.all([fileA, fileB].map((f) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  if (x.info.width !== y.info.width || x.info.height !== y.info.height) return { n: -1 };
  const w = x.info.width;
  let n = 0;
  let box = [Infinity, Infinity, -1, -1];
  for (let i = 0; i < x.data.length; i += 4) {
    if (Math.abs(x.data[i] - y.data[i]) > 8 || Math.abs(x.data[i + 1] - y.data[i + 1]) > 8 || Math.abs(x.data[i + 2] - y.data[i + 2]) > 8) {
      n++;
      const p = i / 4;
      const [px, py] = [p % w, Math.floor(p / w)];
      box = [Math.min(box[0], px), Math.min(box[1], py), Math.max(box[2], px), Math.max(box[3], py)];
    }
  }
  return { n, box: n ? box : null };
}

/** Equal but for the lens filter's generated id (a timestamp) and sub-pixel layout (a menu placed from a measured box). */
const norm = (v) => String(v).replace(/#lg-[^")]+/g, '#lg').replace(/(-?\d+\.\d+)px/g, (_, n) => `${Number(n).toFixed(1)}px`);
const same = (x, y) => x === y || norm(x) === norm(y);

async function compare(la, lb) {
  const names = fs.readdirSync(`${OUT}/${la}`).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  for (const name of names) {
    const A = JSON.parse(fs.readFileSync(`${OUT}/${la}/${name}.json`, 'utf8'));
    const B = JSON.parse(fs.readFileSync(`${OUT}/${lb}/${name}.json`, 'utf8'));
    const lines = [];
    if (A.length !== B.length) lines.push(`  element count ${A.length} vs ${B.length}`);
    for (let i = 0; i < Math.min(A.length, B.length); i++) {
      if (A[i].key !== B[i].key) {
        lines.push(`  #${i} ${A[i].key} vs ${B[i].key}`);
        continue;
      }
      for (const part of ['el', 'before', 'after'])
        for (const [p, v] of Object.entries(A[i][part])) {
          if (MOVING.has(p) || same(v, B[i][part][p])) continue;
          lines.push(`  ${A[i].key} ${part === 'el' ? '' : `::${part} `}${p}: ${v} -> ${B[i][part][p]}`);
        }
    }
    const px = await pixels(`${OUT}/${la}/${name}.png`, `${OUT}/${lb}/${name}.png`);
    console.log(`${name}: ${A.length} elements, ${lines.length} style differences, ${px.n} pixels differ${px.box ? ` in ${px.box.join(',')}` : ''}`);
    for (const l of lines.slice(0, 40)) console.log(l);
    if (lines.length > 40) console.log(`  ... ${lines.length - 40} more`);
  }
}

if (mode === 'capture') await capture(a);
else if (mode === 'compare') await compare(a, b2);
else console.log('node kit2-layer.mjs capture <label> | compare <a> <b>');
