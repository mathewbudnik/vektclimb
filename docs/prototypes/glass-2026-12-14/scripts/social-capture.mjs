// Stills of the map-first social sheets (FeedSheet, ProjectsSheet) at /lab/preview/social, over a still of the real map
// (/?mapfirst=1, HUD hidden) taken first in the same run. GPU raster, 390x844 at DPR 2 (one 1280x800 desktop), signed in,
// every API the sheets call mocked with made-up climbers and real Silver Street walls and climbs (e2e fixture).
// node social-capture.mjs [names...]; PORT=5304. JPEGs go to docs/prototypes/glass-2026-12-14/social/.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-social';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5304';
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/social`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const gym = JSON.parse(sst);
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

// ----- made-up people, real walls -----
// The page's clock is fixed here (Monday 14 Dec 2026, 8:30 PM in Houston), so the day captions read the same every run.
const NOW = Date.parse('2026-12-14T20:30:00-06:00');
const H = 3_600_000;
const D = 24 * H;
const dayOf = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const ME = { id: 'me', displayName: 'Alex', birthYear: 1994, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const person = (userId, name, grade, following = true) => ({ userId, name, ink: null, grade, followable: true, following });
const tally = (respect, mine = false) => ({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: respect }, mine: mine ? ['RESPECT'] : [] });
const SHOWN = { 'Zone 14': 'Comp Wall 14', 'Zone 8': 'Hummingbird 8', Portside: 'Pearl Portside', 'Zone 20': 'Geo 20', 'Zone 4': 'Wave Wall 4' };
const wallBy = (name) => gym.walls.find((w) => w.name === name);
const climbsOn = (name) => gym.climbs.filter((c) => c.wallId === wallBy(name).id && /^V\d+$/.test(c.grade ?? ''));
const HOLD = { '#fc0d1b': 'Red', '#fd9827': 'Orange', '#fffd38': 'Yellow', '#389867': 'Green', '#376bfb': 'Blue', '#7f0f7e': 'Purple', '#fc28fc': 'Pink', '#000000': 'Black', '#ffffff': 'White', '#808080': 'Grey' };
const holdOf = (hex) => HOLD[hex.toLowerCase()] ?? 'Grey';

const lena = person('lena', 'Lena Ortiz', 'V6');
const sam = person('sam', 'Sam Patel', 'V5');
const kai = person('kai', 'Kai Moreno', 'V4');
const ana = person('ana', 'Ana Brooks', 'V3');
const sid = (p, at) => `${p.userId}:sst:${dayOf(at)}`;
const session = (p, at, over) => ({
  id: sid(p, at), type: 'session', at, person: p, gym: 'sst', day: dayOf(at), start: at - 2 * H, end: at, private: false, own: false,
  piecesTaken: [], pieceNames: [], sends: 0, hardest: null, flashes: 0, grades: [], moreGrades: 0, faNames: [], reactions: tally(0), comments: 0, ...over,
});
const grades = (wall, n) => climbsOn(wall).slice(0, n).map((c) => ({ grade: c.grade, hold: holdOf(c.holdColor) }));
const FEED = {
  cards: [
    session(lena, NOW - 1.5 * H, { sends: 9, hardest: 'V6', flashes: 2, grades: [...grades('Zone 14', 4), ...grades('Zone 8', 4)], moreGrades: 1, reactions: tally(6), comments: 3 }),
    { id: 'm-sam-v6', type: 'milestone', at: NOW - 3 * H, person: sam, kind: 'grade', value: 'V6', detail: 'Comp Wall 14', congrats: 4, mine: false },
    session(person('me', 'Alex', 'V4', false), NOW - 5 * H, { own: true, sends: 5, hardest: 'V4', flashes: 1, grades: grades('Portside', 5), reactions: tally(2), comments: 1 }),
    {
      id: 'tog-1', type: 'together', at: NOW - D - 2 * H, gym: 'sst', day: dayOf(NOW - D - 2 * H), start: NOW - D - 4 * H, end: NOW - D - 2 * H, pieceNames: [],
      people: [
        { person: kai, sessionId: sid(kai, NOW - D - 2 * H), sends: 6, hardest: 'V4', piecesTaken: [], reactions: tally(2, true) },
        { person: ana, sessionId: sid(ana, NOW - D - 2 * H), sends: 4, hardest: 'V3', piecesTaken: [], reactions: tally(1) },
      ],
    },
    session(sam, NOW - 3 * D, { sends: 3, hardest: 'V5', flashes: 0, grades: grades('Zone 20', 3), reactions: tally(1), comments: 0 }),
  ],
  nextBefore: null, caughtUp: true, suggestions: null,
};
const FEED_EMPTY = { cards: [], nextBefore: null, caughtUp: true, suggestions: [person('lena', 'Lena Ortiz', 'V6', false), person('sam', 'Sam Patel', 'V5', false), person('kai', 'Kai Moreno', 'V4', false)] };
// Nine climbs for the nine sends the post shows (eight grade chips and one more).
const detailClimbs = [...climbsOn('Zone 14').slice(0, 4).map((c) => ['Zone 14', c]), ...climbsOn('Zone 8').slice(0, 5).map((c) => ['Zone 8', c])];
if (detailClimbs.length !== 9) throw new Error(`fixture has ${detailClimbs.length} climbs for 9 sends`);
const DETAIL = {
  id: sid(lena, NOW - 1.5 * H), person: lena, own: false, private: false, gym: 'sst', day: dayOf(NOW - 1.5 * H), startAt: NOW - 3.5 * H, minutes: 112,
  sends: 9, flashes: 2, hardest: 'V6', piecesTaken: [], pieceNames: [],
  climbs: detailClimbs.map(([w, c], i) => ({ ascentId: `a${i}`, climbId: c.id, clipId: null, at: NOW - 3 * H + i * 600_000, grade: c.grade, hold: holdOf(c.holdColor), holdHex: c.holdColor, wall: SHOWN[w], flash: i === 1 || i === 4, scored: true, reason: null })),
  reactions: tally(6),
  comments: [
    { id: 'k1', author: sam, body: 'That V6 on Comp Wall took me a week. Nice work.', at: NOW - H, own: false },
    { id: 'k2', author: kai, body: 'Saving the blue for Thursday.', at: NOW - 0.5 * H, own: false },
    { id: 'k3', author: { ...lena }, body: 'The heel on the second move is the whole climb.', at: NOW - 0.3 * H, own: false },
  ],
};
const project = (wall, c, over = {}) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: SHOWN[wall], grade: c.grade, hold: holdOf(c.holdColor), holdColor: c.holdColor, setStartedAt: NOW - 12 * D, tries: 0, sentOnTry: null, sentAt: null, createdAt: NOW, ...over });
const PROJECTS = {
  open: [
    project('Zone 14', climbsOn('Zone 14')[0], { tries: 7 }),
    project('Zone 14', climbsOn('Zone 14')[2], { tries: 3 }),
    project('Zone 8', climbsOn('Zone 8')[1], { tries: 0 }),
    project('Portside', climbsOn('Portside')[3], { tries: 2 }),
  ],
  sent: [project('Zone 20', climbsOn('Zone 20')[0], { tries: 6, sentOnTry: 6, sentAt: NOW - 2 * D }), project('Zone 4', climbsOn('Zone 4')[1], { tries: 1, sentOnTry: 1, sentAt: NOW - 6 * D })],
  tries: 19,
};
const LISTS = { lists: [{ id: 'l1', name: 'Board ideas', public: false, count: 4, updatedAt: NOW }, { id: 'l2', name: 'Warm-ups for Tuesday', public: true, count: 6, updatedAt: NOW }] };
const item = (wall, c, over = {}) => ({ climbId: c.id, gymSlug: 'sst', wallId: c.wallId, wallName: SHOWN[wall], grade: c.grade, kind: 'boulder', holdColor: c.holdColor, holdColor2: null, live: true, youSent: false, addedAt: NOW, ...over });
const LIST = {
  id: 'l1', name: 'Board ideas', public: false, own: true, owner: { id: 'me', name: 'Alex' }, updatedAt: NOW,
  items: [item('Zone 14', climbsOn('Zone 14')[1], { youSent: true }), item('Zone 8', climbsOn('Zone 8')[2]), item('Portside', climbsOn('Portside')[0]), item('Zone 20', climbsOn('Zone 20')[2], { live: false })],
};
// A name as long as the list name field takes (40 characters), to see where the pushed title cuts.
const LONG_LIST = { ...LIST, id: 'l4', name: 'Warm-ups for Tuesday and Thursday nights' };

// ----- browser -----
const errors = [];
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
// The real map under the sheet, one still per viewport size (taken on first use).
const mapStills = new Map();

async function newPage({ w = 390, h = 844, feed = FEED, projects = PROJECTS, lists = LISTS, fixedClock = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  // The map's load-in runs on the clock, so the map still keeps the real one.
  if (fixedClock) await page.clock.setFixedTime(NOW);
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`pageerror ${e}`));
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  await page.route('**/api/gyms/sst', (r) => json(r, sst));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date().toISOString(), climbs: {} }));
  await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [], flashedIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/me/projects', (r) => json(r, projects));
  await page.route('**/api/me/lists', (r) => json(r, lists));
  await page.route('**/api/lists/l1', (r) => json(r, LIST));
  await page.route('**/api/lists/l4', (r) => json(r, LONG_LIST));
  await page.route('**/api/feed?*', (r) => json(r, feed));
  await page.route('**/api/sessions/**', (r) => json(r, DETAIL));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  const still = mapStills.get(`${w}x${h}`);
  if (still) await page.route('**/__preview-map.jpg', (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: still }));
  return { ctx, page };
}

async function takeMap(w, h) {
  if (mapStills.has(`${w}x${h}`)) return;
  const { ctx, page } = await newPage({ w, h, fixedClock: false });
  await page.goto(`http://localhost:${PORT}/?mapfirst=1`);
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]', { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 10000 });
  await page.addStyleTag({ content: '[data-map-first-hud]{display:none!important}' });
  await sleep(1500);
  mapStills.set(`${w}x${h}`, await page.screenshot({ type: 'jpeg', quality: 85 }));
  await ctx.close();
}

const preview = (q) => `http://localhost:${PORT}/lab/preview/social${q}`;
// The header's round buttons, by the kit's names, in their sheet.
const BACK = (sheet) => `[data-sheet="${sheet}"] [data-control="back"]`;
const MORE = (sheet) => `[data-sheet="${sheet}"] [data-control="more"]`;
const CLOSE = (sheet) => `[data-sheet="${sheet}"] [data-control="close"]`;
const openSession = async (p) => {
  await p.locator('[data-feed-post="session"] > button').first().click();
  await p.waitForSelector('[data-glass-session]');
  await sleep(700);
};
const pick = async (p, name) => {
  await p.getByRole('menuitem', { name }).click();
  await sleep(900);
};
const scroller = (sel) => `document.querySelector('${sel}').parentElement`;
const shots = {
  feed: { url: '?s=feed', wait: '[data-feed-posts]' },
  'feed-scrolled': { url: '?s=feed', wait: '[data-feed-posts]', act: async (p) => { await p.evaluate(`${scroller('[data-feed-sheet]')}.scrollTop = 520`); await sleep(700); } },
  'feed-empty': { url: '?s=feed', wait: '[data-feed-empty]', opts: { feed: FEED_EMPTY } },
  'feed-session': { url: '?s=feed', wait: '[data-feed-posts]', act: async (p) => { await p.locator('[data-feed-post="session"] > button').first().click(); await p.waitForSelector('[data-glass-session]'); await sleep(900); } },
  'feed-session-menu': { url: '?s=feed', wait: '[data-feed-posts]', act: async (p) => { await openSession(p); await p.locator(MORE('feed')).click(); await p.waitForSelector('[data-session-menu]'); await sleep(900); } },
  'feed-report': { url: '?s=feed', wait: '[data-feed-posts]', act: async (p) => { await openSession(p); await p.locator(MORE('feed')).click(); await pick(p, 'Report Lena Ortiz'); await p.waitForSelector('[data-safety-page="report"]'); } },
  'feed-block': { url: '?s=feed', wait: '[data-feed-posts]', act: async (p) => { await openSession(p); await p.locator(MORE('feed')).click(); await pick(p, 'Block Lena Ortiz'); await p.waitForSelector('[data-safety-page="block"]'); } },
  'feed-report-sent': {
    url: '?s=feed',
    wait: '[data-feed-posts]',
    act: async (p) => {
      await p.route('**/api/reports', (r) => json(r, {}));
      await openSession(p);
      await p.locator(MORE('feed')).click();
      await pick(p, 'Report Lena Ortiz');
      await p.locator('[data-reason="spam"]').click();
      await p.getByRole('button', { name: 'Send', exact: true }).click();
      await p.waitForSelector('[data-report-sent]');
      await sleep(700);
    },
  },
  'feed-session-comments': { url: '?s=feed', wait: '[data-feed-posts]', act: async (p) => { await p.locator('[data-feed-post="session"] > button').first().click(); await p.waitForSelector('[data-session-comments]'); await p.evaluate(`${scroller('[data-feed-sheet]')}.scrollTop = 9999`); await sleep(700); } },
  projects: { url: '?s=projects', wait: '[data-projects-lists] [data-row]' },
  'projects-lists': { url: '?s=projects', wait: '[data-projects-lists] [data-row]', act: async (p) => { await p.evaluate(`${scroller('[data-projects-sheet]')}.scrollTop = 9999`); await sleep(700); } },
  'projects-empty': { url: '?s=projects', wait: '[data-projects-empty]', opts: { projects: { open: [], sent: [], tries: 0 }, lists: { lists: [] } } },
  'projects-list': { url: '?s=projects', wait: '[data-projects-lists] [data-row]', act: async (p) => { await p.locator('[data-row="list-l1"]').click(); await p.waitForSelector('[data-list-page]'); await sleep(900); } },
  'projects-list-menu': { url: '?s=projects&list=l1', wait: '[data-list-page]', act: async (p) => { await p.locator(MORE('projects')).click(); await p.waitForSelector('[data-list-menu]'); await sleep(900); } },
  'projects-list-long': { url: '?s=projects&list=l4', wait: '[data-list-page="l4"]', act: async () => sleep(600) },
  'projects-list-rename': { url: '?s=projects&list=l1', wait: '[data-list-page]', act: async (p) => { await p.locator(MORE('projects')).click(); await pick(p, 'Rename'); await p.waitForSelector('[data-list-name-form]'); } },
  'projects-list-edit': { url: '?s=projects&list=l1', wait: '[data-list-page]', act: async (p) => { await p.locator(MORE('projects')).click(); await pick(p, 'Remove climbs'); await p.waitForSelector('[data-control="list-remove"]'); } },
  'projects-list-delete': { url: '?s=projects&list=l1', wait: '[data-list-page]', act: async (p) => { await p.locator(MORE('projects')).click(); await pick(p, 'Delete list'); await p.waitForSelector('[data-list-delete]'); } },
  'projects-newlist': { url: '?s=projects', wait: '[data-projects-lists] [data-row]', act: async (p) => { await p.locator('[data-new-list]').click(); await p.waitForSelector('[data-list-name-form]'); await p.evaluate(`${scroller('[data-projects-sheet]')}.scrollTop = 9999`); await sleep(900); } },
  // Dragged down by the handle to the half detent: the map shows above it.
  'feed-half': { url: '?s=feed', wait: '[data-feed-posts]', act: async (p) => { const bx = await p.locator('[data-sheet-handle]').boundingBox(); const x = bx.x + bx.width / 2; await p.mouse.move(x, bx.y + 20); await p.mouse.down(); for (let i = 1; i <= 10; i++) { await p.mouse.move(x, bx.y + 20 + i * 34); await sleep(50); } await sleep(400); await p.mouse.up(); await sleep(1200); } },
  // The real routes with the switch on (no preview page): what the shell shows today at /lists and /feed.
  'route-lists': { route: '/lists?mapfirst=1', wait: '[data-projects-lists] [data-row]' },
  'route-feed': { route: '/feed?mapfirst=1', wait: '[data-feed-posts]' },
  'feed-desktop': { url: '?s=feed', wait: '[data-feed-posts]', opts: { w: 1280, h: 800 } },
  // The real route on a desktop window: whether the app's left rail shows beside the sheet before the shell lands.
  'route-feed-desktop': { route: '/feed?mapfirst=1', wait: '[data-feed-posts]', opts: { w: 1280, h: 800 } },
};

const want = process.argv.slice(2);
for (const [name, s] of Object.entries(shots)) {
  if (want.length && !want.includes(name)) continue;
  await takeMap(s.opts?.w ?? 390, s.opts?.h ?? 844);
  const { ctx, page } = await newPage(s.opts);
  await page.goto(s.route ? `http://localhost:${PORT}${s.route}` : preview(s.url));
  await page.waitForSelector(s.wait, { timeout: 15000 });
  await sleep(1300);
  if (s.act) await s.act(page);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 82 });
  console.log(name, 'ok');
  await ctx.close();
}

// ----- click-through: what the sheets do when tapped, asserted (node social-capture.mjs click) -----
if (want.includes('click')) {
  const ok = (cond, what) => {
    if (!cond) throw new Error(what);
  };
  let failed = 0;
  const step = async (name, fn) => {
    // Each step gets its own copy of the feed, which the reactions mock changes as the worker would, so the refetch
    // after a tap returns the new state.
    const feed = structuredClone(FEED);
    const { ctx, page } = await newPage({ feed });
    const sent = [];
    await page.route('**/api/feed/reactions', (r) => {
      const body = r.request().postDataJSON();
      sent.push(body);
      const flip = (t) => {
        const on = t.mine.includes('RESPECT');
        t.counts.RESPECT += on ? -1 : 1;
        t.mine = on ? [] : ['RESPECT'];
      };
      for (const c of feed.cards) {
        if (body.targetType === 'session' && c.id === body.targetId) flip(c.reactions);
        if (body.targetType === 'session' && c.type === 'together') for (const x of c.people) if (x.sessionId === body.targetId) flip(x.reactions);
        if (body.targetType === 'milestone' && c.id === body.targetId) {
          c.congrats += c.mine ? -1 : 1;
          c.mine = !c.mine;
        }
      }
      return json(r, {});
    });
    try {
      await fn(page, sent);
      console.log('ok  ', name);
    } catch (e) {
      failed++;
      console.log('FAIL', name, '-', String(e.message).split('\n')[0]);
    }
    await ctx.close();
  };
  const lenaPost = `[data-feed-post-id="${FEED.cards[0].id}"]`;
  const openFeed = async (p) => {
    await p.goto(preview('?s=feed'));
    await p.waitForSelector('[data-feed-posts]', { timeout: 15000 });
  };
  const openLena = async (p) => {
    await p.locator(`${lenaPost} > button`).first().click();
    await p.waitForSelector('[data-feed-sheet="session"] [data-glass-session]', { timeout: 5000 });
  };
  const pathIs = (path) => (u) => decodeURIComponent(new URL(u).pathname) === path;

  await step('fist bump: a tap sends RESPECT for that session, shows 7 at once, a refetch keeps it, a second tap takes it back', async (p, sent) => {
    await openFeed(p);
    const tile = `${lenaPost} [data-control="respect"]`;
    await p.locator(tile).click();
    await p.waitForSelector(`${lenaPost} [data-respect="on"]`, { timeout: 3000 });
    ok((await p.locator(tile).innerText()).trim() === '7', `tile reads ${await p.locator(tile).innerText()}`);
    ok((await p.locator(tile).getAttribute('aria-label')) === 'Take back your fist bump for Lena Ortiz', 'label after the tap');
    ok(sent.length === 1 && sent[0].targetType === 'session' && sent[0].targetId === FEED.cards[0].id && sent[0].kind === 'RESPECT', `POST ${JSON.stringify(sent)}`);
    await sleep(1500);
    ok((await p.locator(`${lenaPost} [data-respect="on"]`).count()) === 1, 'flipped back after the refetch');
    await p.locator(tile).click();
    await p.waitForSelector(`${lenaPost} [data-respect="off"]`, { timeout: 3000 });
    ok((await p.locator(tile).innerText()).trim() === '6', 'not back to 6');
  });

  await step('Congratulate: a tap sends it for that milestone and reads Congratulated, 5 congratulated', async (p, sent) => {
    await openFeed(p);
    const post = '[data-feed-post-id="m-sam-v6"]';
    await p.locator(`${post} [data-control="congratulate"]`).click();
    await p.waitForSelector(`${post} [data-congratulate="on"]`, { timeout: 3000 });
    const t = await p.locator(post).innerText();
    ok(/Congratulated/.test(t) && /5 congratulated/.test(t), `post reads ${JSON.stringify(t)}`);
    ok(sent.length === 1 && sent[0].targetType === 'milestone' && sent[0].targetId === 'm-sam-v6' && sent[0].kind === 'RESPECT', `POST ${JSON.stringify(sent)}`);
  });

  await step('a post pushes its session inside the sheet; Back pops to the feed where it was scrolled', async (p) => {
    await openFeed(p);
    const sc = `${scroller('[data-feed-sheet]')}.scrollTop`;
    await p.evaluate(`${sc} = 200`);
    await sleep(300);
    const before = await p.evaluate(sc);
    // A DOM click: Playwright's own click would scroll the post into view first and move what is being measured.
    await p.evaluate((sel) => document.querySelector(sel).click(), `${lenaPost} > button`);
    await p.waitForSelector('[data-feed-sheet="session"] [data-glass-session]', { timeout: 5000 });
    const head = await p.locator('[data-sheet]').innerText();
    ok(head.includes('Lena Ortiz') && head.includes('Silver Street · Today · 1h 52m'), `session header ${JSON.stringify(head.slice(0, 80))}`);
    ok(/1h ago|\dm ago/.test(await p.locator('[data-session-comment]').first().innerText()), 'comment time is not relative');
    await p.locator(BACK('feed')).click();
    await p.waitForSelector('[data-feed-sheet="feed"] [data-feed-posts]', { timeout: 3000 });
    await sleep(500);
    const after = await p.evaluate(sc);
    ok(Math.abs(after - before) < 4, `scroll ${before} -> ${after}`);
  });

  await step('Escape in a session goes back to the feed; Escape on the feed closes the sheet', async (p) => {
    await openFeed(p);
    await openLena(p);
    await p.keyboard.press('Escape');
    await p.waitForSelector('[data-feed-sheet="feed"]', { timeout: 3000 });
    ok((await p.locator('[data-preview-closed]').count()) === 0, 'the first Escape closed the sheet');
    await p.keyboard.press('Escape');
    await p.waitForSelector('[data-preview-closed]', { timeout: 3000 });
  });

  await step('More in a session: a tap on the dimmed page closes the menu and leaves the sheet where it was', async (p) => {
    await openFeed(p);
    await openLena(p);
    const top = async () => (await p.locator('[data-sheet="feed"]').boundingBox()).y;
    const before = await top();
    await p.locator(MORE('feed')).click();
    await p.waitForSelector('[data-session-menu]', { timeout: 3000 });
    // Down on the scrim, a drag's worth of travel, then up: the menu closes, and the sheet must not follow the pointer.
    await p.mouse.move(195, 760);
    await p.mouse.down();
    await p.mouse.move(195, 800, { steps: 6 });
    await p.mouse.up();
    await p.waitForSelector('[data-session-menu]', { state: 'detached', timeout: 3000 });
    await sleep(600);
    ok(Math.abs((await top()) - before) < 2, `sheet moved ${before} -> ${await top()}`);
    ok((await p.locator('[data-feed-sheet="session"]').count()) === 1, 'left the session');
  });

  await step('Report from a session pushes inside the sheet (no sheet over it); Escape and Back return to the session', async (p) => {
    await openFeed(p);
    await openLena(p);
    await p.locator(MORE('feed')).click();
    await p.getByRole('menuitem', { name: 'Report Lena Ortiz' }).click();
    await p.waitForSelector('[data-feed-sheet="safety"] [data-safety-page="report"]', { timeout: 3000 });
    // The old safety sheet (safety/PersonMenu's, [data-person-sheet]) used to open over the glass one.
    ok((await p.locator('[data-person-sheet]').count()) === 0 && (await p.locator('[data-sheet]').count()) === 1, 'a second sheet opened');
    const head = await p.locator('[data-sheet="feed"]').innerText();
    ok(head.startsWith('Report') && head.includes('Lena Ortiz'), `report header ${JSON.stringify(head.slice(0, 40))}`);
    await p.keyboard.press('Escape');
    await p.waitForSelector('[data-feed-sheet="session"] [data-glass-session]', { timeout: 3000 });
    await p.locator(MORE('feed')).click();
    await p.getByRole('menuitem', { name: 'Block Lena Ortiz' }).click();
    await p.waitForSelector('[data-safety-page="block"]', { timeout: 3000 });
    await p.locator(BACK('feed')).click();
    await p.waitForSelector('[data-feed-sheet="session"] [data-glass-session]', { timeout: 3000 });
  });

  await step('comment: an empty Post sends nothing; Enter posts once and clears the field; a tap on Post posts once', async (p) => {
    const posts = [];
    await p.route('**/api/sessions/**/comments', (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      const { body } = r.request().postDataJSON();
      posts.push(body);
      return json(r, { id: `new${posts.length}`, author: person('me', 'Alex', 'V4', false), body, at: NOW, own: true });
    });
    await openFeed(p);
    await openLena(p);
    const field = p.getByRole('textbox', { name: 'Add a comment' });
    await p.locator('[data-control="post"]').click();
    await sleep(500);
    ok(posts.length === 0, `an empty Post sent ${posts.length}`);
    await field.fill('Nice one');
    await field.press('Enter');
    await p.waitForSelector('[data-session-comment="new1"]', { timeout: 3000 });
    ok(posts.length === 1 && posts[0] === 'Nice one', `Enter sent ${JSON.stringify(posts)}`);
    ok((await field.inputValue()) === '', 'the field kept the text after posting');
    await field.fill('See you Thursday');
    await p.locator('[data-control="post"]').click();
    await p.waitForSelector('[data-session-comment="new2"]', { timeout: 3000 });
    await sleep(300);
    ok(posts.length === 2 && posts[1] === 'See you Thursday', `Post sent ${JSON.stringify(posts)}`);
    ok((await field.inputValue()) === '', 'the field kept the text after Post');
  });

  await step('list name: Enter and Save rename once each, a blank name sends nothing, Cancel closes the field; Create makes a list and opens it', async (p) => {
    const patches = [];
    const made = [];
    await p.route('**/api/lists/l1', (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback();
      patches.push(r.request().postDataJSON());
      return json(r, {});
    });
    await p.route('**/api/lists', (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      made.push(r.request().postDataJSON());
      return json(r, { id: 'l9' });
    });
    await p.route('**/api/lists/l9', (r) => json(r, { ...LIST, id: 'l9', name: 'Hard reds', items: [] }));
    await p.goto(preview('?s=projects&list=l1'));
    await p.waitForSelector('[data-list-page="l1"]', { timeout: 15000 });
    const rename = async () => {
      await p.locator(MORE('projects')).click();
      await p.getByRole('menuitem', { name: 'Rename' }).click();
      await p.waitForSelector('[data-list-name-form]', { timeout: 3000 });
      return p.getByRole('textbox', { name: 'List name' });
    };
    let field = await rename();
    ok((await field.inputValue()) === 'Board ideas', 'the field does not start on the name');
    await field.fill('Board ideas 2');
    await field.press('Enter');
    await p.waitForSelector('[data-list-name-form]', { state: 'detached', timeout: 3000 });
    ok(patches.length === 1 && patches[0].name === 'Board ideas 2', `Enter sent ${JSON.stringify(patches)}`);
    field = await rename();
    await field.fill('Board v3');
    await p.locator('[data-control="list-name-save"]').click();
    await p.waitForSelector('[data-list-name-form]', { state: 'detached', timeout: 3000 });
    ok(patches.length === 2 && patches[1].name === 'Board v3', `Save sent ${JSON.stringify(patches)}`);
    field = await rename();
    await field.fill('   ');
    await p.locator('[data-control="list-name-save"]').click();
    await sleep(500);
    ok(patches.length === 2, 'a blank name was sent');
    await p.locator('[data-control="list-name-cancel"]').click();
    await p.waitForSelector('[data-list-name-form]', { state: 'detached', timeout: 3000 });
    ok(patches.length === 2, 'Cancel sent a rename');
    await p.locator(BACK('projects')).click();
    await p.waitForSelector('[data-new-list]', { timeout: 5000 });
    await p.locator('[data-new-list]').click();
    const name = p.getByRole('textbox', { name: 'List name' });
    await name.fill('Hard reds');
    await p.locator('[data-control="list-name-save"]').click();
    await p.waitForSelector('[data-projects-sheet="list"] [data-list-page="l9"]', { timeout: 5000 });
    ok(made.length === 1 && made[0].name === 'Hard reds' && made[0].public === false, `Create sent ${JSON.stringify(made)}`);
  });

  await step('a climb in the session opens /climb/$id', async (p) => {
    await openFeed(p);
    await openLena(p);
    await p.locator('[data-session-climb="a0"]').click();
    await p.waitForURL(pathIs(`/climb/${DETAIL.climbs[0].climbId}`), { timeout: 5000 });
  });

  await step('a project opens /climb/$id', async (p) => {
    await p.goto(preview('?s=projects'));
    const id = PROJECTS.open[0].climbId;
    await p.waitForSelector(`[data-project="${id}"]`, { timeout: 15000 });
    await p.locator(`[data-project="${id}"]`).click();
    await p.waitForURL(pathIs(`/climb/${id}`), { timeout: 5000 });
  });

  await step('a list pushes inside the Projects sheet; Back pops to Projects where it was scrolled', async (p) => {
    await p.goto(preview('?s=projects'));
    await p.waitForSelector('[data-projects-lists] [data-row]', { timeout: 15000 });
    const sc = `${scroller('[data-projects-sheet]')}.scrollTop`;
    await p.evaluate(`${sc} = 9999`);
    await sleep(300);
    const before = await p.evaluate(sc);
    await p.evaluate(() => document.querySelector('[data-row="list-l1"]').click());
    await p.waitForSelector('[data-projects-sheet="list"] [data-list-page]', { timeout: 5000 });
    ok((await p.locator('[data-list-name]').innerText()).includes('Board ideas'), 'list name');
    await p.locator(BACK('projects')).click();
    await p.waitForSelector('[data-projects-sheet="projects"] [data-projects-lists] [data-row]', { timeout: 3000 });
    await sleep(500);
    const after = await p.evaluate(sc);
    ok(before > 100 && Math.abs(after - before) < 4, `scroll ${before} -> ${after}`);
  });

  await step('Report this list on someone else\'s list pushes inside the Projects sheet; Back returns to the list', async (p) => {
    await p.route('**/api/lists/l3', (r) => json(r, { ...LIST, id: 'l3', name: 'Sam\'s warm-ups', own: false, public: true, owner: { id: 'sam', name: 'Sam Patel' } }));
    await p.goto(preview('?s=projects&list=l3'));
    await p.waitForSelector('[data-list-page="l3"]', { timeout: 15000 });
    await p.locator(MORE('projects')).click();
    await p.getByRole('menuitem', { name: 'Report this list' }).click();
    await p.waitForSelector('[data-projects-sheet="safety"] [data-safety-page="report"]', { timeout: 3000 });
    ok((await p.locator('[data-person-sheet]').count()) === 0 && (await p.locator('[data-sheet]').count()) === 1, 'a second sheet opened');
    await p.locator(BACK('projects')).click();
    await p.waitForSelector('[data-projects-sheet="list"] [data-list-page="l3"]', { timeout: 3000 });
  });

  await step('switch on, at /feed: close lands on the map at /', async (p) => {
    await p.goto(`http://localhost:${PORT}/feed?mapfirst=1`);
    await p.waitForSelector('[data-feed-posts]', { timeout: 15000 });
    await p.locator(CLOSE('feed')).click();
    await p.waitForURL(pathIs('/'), { timeout: 5000 });
  });

  await step('switch off: /feed and /projects are the old pages, no glass sheet', async (p) => {
    await p.goto(`http://localhost:${PORT}/feed?mapfirst=0`);
    await p.waitForSelector('[data-feed-view]', { timeout: 15000 });
    ok((await p.locator('[data-feed-sheet]').count()) === 0, 'glass feed with the switch off');
    await p.goto(`http://localhost:${PORT}/projects?mapfirst=0`);
    await sleep(2500);
    ok((await p.locator('[data-projects-sheet]').count()) === 0, 'glass projects with the switch off');
  });
  console.log(failed ? `${failed} step(s) failed` : 'click-through: every step ok');
}
await b.close();
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'console clean');
