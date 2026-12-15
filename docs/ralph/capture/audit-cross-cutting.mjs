// Cross-cutting audit stills (Ralph loop, 2026-12-14): the climb page with a rating and votes, before a send and
// signed out; its menus; and the parked features (crews, divisions, first-ascent naming) still on screens off the map.
//   RALPH_SERVER=external RALPH_PORT=5401 node scripts/ralph/capture.mjs docs/ralph/capture/audit-cross-cutting.mjs
export const id = 'audit-cross-cutting';

const T = Date.now();
const H = 3_600_000;
const DAY = 864e5;
/** Today at Silver Street (America/Chicago), as the app's gymToday() reads it. */
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(T));

// A real Arch climb from apps/web/e2e/fixtures/sst-gym.json, so the hero map and the crumb render.
const CLIMB = 'sst-c2255753';
const person = (userId, name, over = {}) => ({ userId, name, ink: null, grade: 'V4', followable: true, following: false, ...over });

const SENDERS = [
  { id: 'u2', name: 'Ada', at: T - 2 * H, flash: true },
  { id: 'u3', name: 'Bo', at: T - 26 * H, flash: false },
  { id: 'u4', name: 'Lena', at: T - 3 * DAY, flash: false },
];
const climbPage = (over = {}) => ({
  id: CLIMB,
  gymSlug: 'sst',
  wallId: 'sst-w4497',
  wallName: 'Arch',
  grade: 'V4',
  gradeNumeric: 4,
  kind: 'boulder',
  holdColor: '#fc0d1b',
  holdColor2: null,
  setDate: T - 9 * DAY,
  setters: ['Jamie', 'Rosa'],
  setterTags: ['CRIMP'],
  climberTags: [{ tag: 'OVERHANG', count: 4 }],
  crowdGrade: 4,
  sends: 18,
  recentSenders: SENDERS,
  youSent: false,
  youProject: false,
  live: true,
  rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null },
  ...over,
});
/** Sent and rated: my 4 stars and "As set", the crowd's average and spread open (3+ others voted). */
const RATED = climbPage({
  youSent: true,
  rating: {
    canRate: true,
    canVoteGrade: true,
    mine: { stars: 4, gradeVote: 0 },
    stars: { average: 4.2, othersNeeded: 0 },
    grade: { softer: 3, asSet: 11, harder: 4, othersNeeded: 0 },
  },
});
const COMMENTS = {
  items: [
    { id: 'cm1', author: person('u2', 'Ada'), body: 'Left heel on the arete makes the crux.', at: T - 5 * H, own: false },
    { id: 'cm2', author: person('me', 'Mat'), body: 'Took me three goes to stick the pinch.', at: T - 30 * H, own: true },
  ],
  total: 2,
  nextCursor: null,
};
const SESSIONS = {
  sessions: [
    {
      gym: 'sst', day: TODAY, start: T - 2 * H, end: T - 10 * 60_000, sends: 4, flashes: 1, scored: 4, xp: 120, walls: ['Arch'],
      climbs: [{ ascentId: 'a1', at: T - H, grade: 'V4', hold: 'Red', wall: 'Arch', flash: false, scored: true, reason: null }],
      tries: 2,
    },
  ],
  weeks: [],
};

/** Everything the climb page asks for besides the page itself. */
async function climbRoutes(page, json, body) {
  await page.route(`**/api/climbs/${CLIMB}`, (r) => json(r, body));
  await page.route(`**/api/climbs/${CLIMB}/comments*`, (r) => json(r, COMMENTS));
  await page.route('**/api/me/lists*', (r) => json(r, { lists: [{ id: 'L1', name: 'Arch warm-ups', public: false, count: 3, updatedAt: T, has: false }] }));
  await page.route('**/api/me/sessions', (r) => json(r, SESSIONS));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: TODAY }));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/me/weeks', (r) => json(r, { goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: [] }));
  await page.route('**/api/reports/mine', (r) => json(r, { player: [], crew: [], fa: [], clip: [], climb: [], climb_comment: [], session_comment: [] }));
  await page.route('**/api/blocks', (r) => json(r, { blocked: [] }));
}

/** Prints the computed type and colour of the climb page's title, crumb, card label and buttons. */
async function measureClimb(page) {
  const out = await page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const s = getComputedStyle(el);
      return { text: el.textContent.trim().slice(0, 40), size: s.fontSize, weight: s.fontWeight, transform: s.textTransform, color: s.color, bg: s.backgroundColor };
    };
    return {
      crumb: pick('[data-climb-crumb]'),
      title: pick('[data-climb-head] h2'),
      logSend: pick('[data-log-send]'),
      ratingHeading: pick('[data-climb-rating] h2'),
      star: pick('[data-climb-rating] [data-star="1"] svg'),
      sessionCount: pick('[data-session-count]'),
      appTitle: pick('header h1'),
    };
  });
  console.log(`  measure ${page.viewportSize().width}: ${JSON.stringify(out)}`);
  await typeScan(page, 'climb');
}

/** Every visible text's weight, and any text under 12 px or at 20 px and over, on the screen as shot. */
async function typeScan(page, label) {
  const out = await page.evaluate(() => {
    const small = new Set();
    const big = new Set();
    const weights = {};
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const t = n.textContent.trim();
      const el = n.parentElement;
      if (!t || !el) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none') continue;
      const size = parseFloat(s.fontSize);
      weights[s.fontWeight] = (weights[s.fontWeight] ?? 0) + 1;
      if (size < 12) small.add(`${size}px ${s.fontWeight} ${s.textTransform} "${t.slice(0, 28)}"`);
      if (size >= 20) big.add(`${size}px ${s.fontWeight} "${t.slice(0, 28)}"`);
    }
    return { weights, small: [...small].slice(0, 14), big: [...big].slice(0, 10) };
  });
  console.log(`  type ${label} ${page.viewportSize().width}: ${JSON.stringify(out)}`);
}

/** Holds the pointer on Log send, reads its transform mid-press, then lets go: the Log send sheet opens. */
async function pressLogSend(page) {
  const box = await page.locator('[data-log-send]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(160);
  const pressed = await page.evaluate(() => getComputedStyle(document.querySelector('[data-log-send]')).transform);
  await page.mouse.up();
  await page.waitForTimeout(500);
  console.log(`  press Log send ${page.viewportSize().width}: ${pressed}`);
  await typeScan(page, 'log-send-sheet');
}

const scrollTo = (sel) => async (page) => {
  await page.locator(sel).first().scrollIntoViewIfNeeded();
  await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'start' }), sel);
};

// ---- Inbox: a lost wall with a take-back, a league week, a crew send, a new set, a respect.
const INBOX = {
  unread: 3,
  items: [
    { id: 'lost:1', kind: 'wall_taken', at: T - 40 * 60_000, title: 'Ada took Arch from you', detail: '2 sends to take it back', wall: 'Arch', href: '/?gym=sst&wall=sst-w4497', cta: 'Take it back' },
    { id: 'league:2026-12-07', kind: 'league_week', at: T - 20 * H, title: 'Week ended: you finished 3rd', detail: 'Promoted to Terranova', href: '/stack?gym=sst' },
    { id: 'send:s1', kind: 'crew_send', at: T - 26 * H, title: 'Bo flashed V5 Red on the Arch', detail: null, wall: 'Arch' },
    { id: 'newset:w:1', kind: 'new_set', at: T - 2 * DAY, title: 'New set on the Hummingbird', detail: '12 climbs', wall: 'Hummingbird', href: '/?gym=sst&wall=sst-w4492' },
    { id: 'respect:1', kind: 'respect', at: T - 3 * DAY, title: 'Lena gave your session respect', detail: null },
  ],
};

// ---- Feed: a session with a named FA, a promotion milestone, the private week card with its division line.
const tally = { counts: { SEND: 0, BURL: 1, CLEAN: 0, RESPECT: 3 }, mine: [] };
const FEED = {
  cards: [
    {
      type: 'session', id: `u2:sst:${TODAY}`, at: T - 2 * H, person: person('u2', 'Ada', { following: true }), gym: 'sst', day: TODAY, start: T - 4 * H, end: T - 2 * H,
      private: false, own: false, piecesTaken: [], pieceNames: [], sends: 7, hardest: 'V6', flashes: 2,
      grades: [{ grade: 'V6', hold: 'Red' }, { grade: 'V5', hold: 'Blue' }, { grade: 'V4', hold: 'Yellow' }], moreGrades: 2,
      faNames: [{ wall: 'Arch', name: 'Crimp city' }], reactions: tally, comments: 2,
    },
    { type: 'milestone', id: 'u3:promotion:Terranova', at: T - 9 * H, person: person('u3', 'Bo', { following: true }), kind: 'promotion', value: 'Terranova', detail: 'Finished 2nd in Jade', congrats: 4, mine: false },
    { type: 'week', id: 'wk1', at: T - 30 * H, weekStart: '2026-12-07', sessions: 3, piecesHeld: 2, holdXp: 140, division: { floor: 'Terranova', result: 'up' } },
  ],
  nextBefore: null,
  caughtUp: true,
  suggestions: null,
};
async function feedRoutes(page, json) {
  await page.route('**/api/feed?*', (r) => json(r, FEED));
  await page.route('**/api/me/following', (r) => json(r, { people: [] }));
  await page.route('**/api/me/session-privacy', (r) => json(r, { private: [] }));
  await page.route('**/api/me/checklist', (r) => json(r, { show: false, done: { notifications: true, follow: true, climb: true, invite: false } }));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: TODAY }));
  await page.route('**/api/me/inbox*', (r) => json(r, INBOX));
}

// ---- Someone else's session, for the person menu.
const SESSION_DETAIL = {
  id: `u2:sst:${TODAY}`, person: person('u2', 'Ada', { following: true }), own: false, private: false, gym: 'sst', day: TODAY, startAt: T - 4 * H, minutes: 95,
  sends: 7, flashes: 2, hardest: 'V6', piecesTaken: [], pieceNames: [],
  climbs: [{ ascentId: 'a9', climbId: CLIMB, clipId: null, at: T - 3 * H, grade: 'V4', hold: 'Red', holdHex: '#fc0d1b', wall: 'Arch', flash: true, scored: true, reason: null }],
  reactions: tally, comments: [],
};
export const shots = [
  {
    name: 'climb-rated',
    url: `/climb/${CLIMB}`,
    waitFor: '[data-climb-head]',
    routes: (page, { json }) => climbRoutes(page, json, RATED),
    act: measureClimb,
  },
  {
    name: 'climb-log-send-sheet',
    url: `/climb/${CLIMB}`,
    waitFor: '[data-log-send]',
    routes: (page, { json }) => climbRoutes(page, json, climbPage()),
    act: pressLogSend,
  },
  {
    name: 'climb-rated-rating',
    url: `/climb/${CLIMB}`,
    waitFor: '[data-climb-rating]',
    routes: (page, { json }) => climbRoutes(page, json, RATED),
    act: scrollTo('[data-climb-rating]'),
  },
  {
    name: 'climb-unsent',
    url: `/climb/${CLIMB}`,
    waitFor: '[data-climb-head]',
    routes: (page, { json }) => climbRoutes(page, json, climbPage()),
  },
  {
    name: 'climb-unsent-details',
    url: `/climb/${CLIMB}`,
    waitFor: '[data-climb-facts]',
    routes: (page, { json }) => climbRoutes(page, json, climbPage()),
    act: scrollTo('[data-climb-timer], [data-climb-facts]'),
  },
  {
    name: 'climb-signedout',
    url: `/climb/${CLIMB}`,
    signedIn: false,
    waitFor: '[data-climb-head]',
    routes: (page, { json }) => climbRoutes(page, json, climbPage({ rating: null, recentSenders: [] })),
  },
  {
    name: 'climb-more-menu',
    url: `/climb/${CLIMB}`,
    waitFor: '[data-climb-more]',
    routes: (page, { json }) => climbRoutes(page, json, RATED),
    act: async (page) => {
      await page.click('[data-climb-more]');
    },
  },
  {
    name: 'climb-comment-menu',
    url: `/climb/${CLIMB}`,
    waitFor: '[data-comment-menu="cm1"]',
    routes: (page, { json }) => climbRoutes(page, json, RATED),
    act: async (page) => {
      await page.locator('[data-comment-menu="cm1"]').scrollIntoViewIfNeeded();
      await page.click('[data-comment-menu="cm1"]');
    },
  },
  {
    name: 'inbox',
    url: '/inbox',
    waitFor: '[data-inbox-list]',
    routes: async (page, { json }) => {
      await page.route('**/api/me/inbox*', (r) => json(r, INBOX));
      await page.route('**/api/me/inbox/seen', (r) => json(r, { ok: true }));
      await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: TODAY }));
    },
    act: (page) => typeScan(page, 'inbox'),
  },
  {
    name: 'feed',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    routes: (page, { json }) => feedRoutes(page, json),
    act: (page) => typeScan(page, 'feed'),
  },
  {
    name: 'feed-week-card',
    url: '/feed?view=following',
    waitFor: '[data-feed-card="week"]',
    routes: (page, { json }) => feedRoutes(page, json),
    act: scrollTo('[data-feed-card="milestone"]'),
  },
  {
    name: 'feed-post-menu',
    url: '/feed?view=following',
    waitFor: '[data-post-menu]',
    routes: (page, { json }) => feedRoutes(page, json),
    act: async (page) => {
      await page.click('[data-post-menu]');
    },
  },
  {
    name: 'feed-crew-tab',
    url: '/feed?view=crew',
    waitFor: '[data-feed-view="crew"]',
    routes: async (page, { json }) => {
      await feedRoutes(page, json);
      await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
      await page.route('**/api/gyms/*/crews*', (r) => json(r, { crews: [{ id: 'c1', name: 'Low Tide', members: 4, score: 7 }] }));
    },
  },
  {
    name: 'settings',
    url: '/settings',
    waitFor: '[data-settings-crew]',
    routes: async (page, { json }) => {
      await page.route('**/api/me/following', (r) => json(r, { people: [] }));
      await page.route('**/api/blocks', (r) => json(r, { blocked: [] }));
      await page.route('**/api/me/imports', (r) => json(r, { imports: [] }));
      await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: TODAY }));
    },
    act: (page) => typeScan(page, 'settings'),
  },
  {
    name: 'settings-crew',
    url: '/settings',
    waitFor: '[data-settings-crew]',
    routes: async (page, { json }) => {
      await page.route('**/api/me/following', (r) => json(r, { people: [] }));
      await page.route('**/api/blocks', (r) => json(r, { blocked: [] }));
      await page.route('**/api/me/imports', (r) => json(r, { imports: [] }));
      await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: TODAY }));
    },
    act: async (page) => {
      await page.evaluate(() => document.querySelector('[data-settings-crew]')?.closest('section')?.scrollIntoView({ block: 'start' }));
    },
  },
  {
    name: 'session-person-menu',
    url: `/session/u2:sst:${TODAY}`,
    waitFor: '[data-person-menu]',
    routes: async (page, { json }) => {
      await page.route(`**/api/sessions/u2/sst/${TODAY}`, (r) => json(r, SESSION_DETAIL));
      await page.route('**/api/reports/mine', (r) => json(r, { player: [], crew: [], fa: [], clip: [], climb: [], climb_comment: [], session_comment: [] }));
      await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: TODAY }));
    },
    act: async (page) => {
      await page.click('[data-person-menu]');
    },
  },
  {
    name: 'climb-error',
    url: `/climb/${CLIMB}`,
    waitFor: 'main',
    routes: async (page, { json }) => {
      await climbRoutes(page, json, RATED);
      await page.route(`**/api/climbs/${CLIMB}`, (r) => json(r, { error: 'server' }, 500));
    },
    act: async (page) => {
      await page.waitForTimeout(2500);
    },
  },
];
