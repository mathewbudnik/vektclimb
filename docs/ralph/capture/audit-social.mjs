// Audit stills for the social group: Feed (all tabs, a post, Respect, comments), the session page, Inbox, a climber's
// page, and the report / block flow reached from them. Every /api call is mocked here; shapes follow
// packages/shared/src/feed.ts and api.ts and the e2e specs (climber, inbox, sessions, person-menu, crew.fixture).
export const id = 'audit-social';

const H = 3_600_000;
const NOW = Date.now();
const TZ = 'America/Chicago';
const dayOf = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const TODAY = dayOf(NOW);
const YESTERDAY = dayOf(NOW - 24 * H);
const DAYS_AGO = (n) => dayOf(NOW - n * 24 * H);

const zero = { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 };
const tally = (respect, mine = false) => ({ counts: { ...zero, RESPECT: respect }, mine: mine ? ['RESPECT'] : [] });
const person = (userId, name, o = {}) => ({ userId, name, ink: null, grade: null, followable: false, following: true, ...o });

const LENA = person('u7', 'Lena K.', { ink: 'teal', grade: 'V6' });
const SAM = person('u8', 'Sam R.', { ink: 'orange', grade: 'V5' });
const ANA = person('u9', 'Ana P.', { ink: 'pink', grade: 'V4' });
const BO = person('u11', 'Bo T.', { ink: 'sunflower', grade: 'V7' });
const CY = person('u12', 'Cy W.', { ink: 'blue', grade: 'V3' });
const ME_P = person('me', 'Mat', { followable: false, following: false });
const STRANGER = (id, name, grade) => person(id, name, { followable: true, following: false, grade });

// SST fixture wall ids (apps/web/e2e/fixtures/sst-gym.json).
const W = { arch: 'sst-w4497', portside: 'sst-w4503', starboard: 'sst-w4510', z4: 'sst-w4490', z7: 'sst-w4493', z1: 'sst-w4492' };

const sessionCard = (o) => ({
  type: 'session', id: o.id, at: o.at, person: o.person, gym: 'sst', day: o.day, start: o.at - 2 * H, end: o.at,
  private: false, own: false, piecesTaken: [], pieceNames: [], sends: 6, spray: null, hardest: 'V5', flashes: 2,
  grades: [{ grade: 'V5', hold: 'Blue' }, { grade: 'V4', hold: 'Red' }, { grade: 'V4', hold: 'Green' }, { grade: 'V3', hold: 'Yellow' }],
  moreGrades: 0, faNames: [], reactions: tally(0), comments: 0, ...o,
});

const LENA_SESSION_ID = `u7:sst:${YESTERDAY}`;
const MY_TODAY_ID = `me:sst:${TODAY}`;

const FOLLOWING_CARDS = [
  sessionCard({
    id: LENA_SESSION_ID, at: NOW - 1.5 * H, person: LENA, day: YESTERDAY, piecesTaken: [W.arch, W.z4], pieceNames: ['Arch', 'Zone 4'],
    sends: 9, hardest: 'V6', flashes: 3, moreGrades: 1,
    grades: [
      { grade: 'V6', hold: 'Purple' }, { grade: 'V5', hold: 'Blue' }, { grade: 'V5', hold: 'Red' }, { grade: 'V4', hold: 'Green' },
      { grade: 'V4', hold: 'Yellow' }, { grade: 'V3', hold: 'Black' }, { grade: 'V3', hold: 'White' }, { grade: 'V2', hold: 'Pink' },
    ],
    faNames: [{ wall: 'Zone 4', name: 'Sunday Drive' }], reactions: tally(4), comments: 2,
  }),
  {
    type: 'together', id: 'tg1', at: NOW - 3 * H, gym: 'sst', day: TODAY, start: NOW - 5 * H, end: NOW - 3 * H, pieceNames: ['Portside'],
    people: [
      { person: SAM, sessionId: `u8:sst:${TODAY}`, sends: 7, hardest: 'V5', piecesTaken: [W.portside], reactions: tally(2) },
      { person: ANA, sessionId: `u9:sst:${TODAY}`, sends: 4, hardest: 'V4', piecesTaken: [], reactions: tally(1, true) },
      { person: ME_P, sessionId: MY_TODAY_ID, sends: 6, hardest: 'V5', piecesTaken: [], reactions: tally(3) },
    ],
  },
  { type: 'milestone', id: 'u9:grade:V5', at: NOW - 4 * H, person: ANA, kind: 'grade', value: 'V5', detail: 'Blue on Zone 7', congrats: 3, mine: false },
  sessionCard({ id: MY_TODAY_ID, at: NOW - 5 * H, person: ME_P, own: true, day: TODAY, sends: 6, hardest: 'V5', flashes: 2, reactions: tally(3), comments: 1 }),
  { type: 'raid', id: 'raid1', at: NOW - 7 * H, gym: 'sst', wallId: W.starboard, pieceName: 'Starboard', taker: BO, note: '2 more sends take it back', cta: 'Take it back' },
  { type: 'milestone', id: 'u11:promotion:Silver', at: NOW - 9 * H, person: BO, kind: 'promotion', value: 'Silver League', detail: 'Finished 2nd in Bronze', congrats: 5, mine: true },
  { type: 'milestone', id: 'u12:level:12', at: NOW - 20 * H, person: CY, kind: 'level', value: '12', detail: '2,400 XP', congrats: 0, mine: false },
  { type: 'night', id: 'night1', at: NOW - 26 * H, gym: 'sst', day: YESTERDAY, climbers: 41, sends: 286, piecesTaken: 9, changedWallIds: [W.arch, W.z4, W.portside], sentence: 'Arch changed hands three times.' },
  { type: 'newSet', id: 'set1', at: NOW - 30 * H, gym: 'sst', wallIds: [W.z7], wallName: 'Zone 7', climbs: 12, low: 'V0', high: 'V7' },
  { type: 'week', id: 'week1', at: NOW - 50 * H, weekStart: DAYS_AGO(8), sessions: 3, piecesHeld: 4, holdXp: 120, division: { floor: 'Silver', result: 'up' } },
  sessionCard({ id: `me:sst:${DAYS_AGO(3)}`, at: NOW - 72 * H, person: ME_P, own: true, private: true, day: DAYS_AGO(3), sends: 3, hardest: 'V3', flashes: 0, grades: [{ grade: 'V3', hold: 'Yellow' }, { grade: 'V2', hold: 'Orange' }, { grade: 'V1', hold: null }] }),
];

const GYM_CARDS = [
  sessionCard({ id: `u20:sst:${TODAY}`, at: NOW - 0.5 * H, person: STRANGER('u20', 'Priya N.', 'V6'), day: TODAY, sends: 11, hardest: 'V7', flashes: 4, spray: { sends: 3, hardestName: 'Night Shift' }, reactions: tally(1) }),
  sessionCard({ id: `u21:sst:${TODAY}`, at: NOW - 2 * H, person: STRANGER('u21', 'A climber', null), day: TODAY, sends: 2, hardest: 'V2', flashes: 1 }),
  sessionCard({ id: `u22:sst:${TODAY}`, at: NOW - 2.5 * H, person: STRANGER('u22', 'Marcus Delacroix-Whitfield', 'V5'), day: TODAY, piecesTaken: [W.z1], pieceNames: ['Zone 1'], sends: 5, hardest: 'V5' }),
  ...FOLLOWING_CARDS.slice(0, 1),
];

const SUGGESTIONS = [STRANGER('u20', 'Priya N.', 'V6'), STRANGER('u22', 'Marcus D.', 'V5'), STRANGER('u23', 'Jo L.', 'V3')];

const feedBody = (cards, o = {}) => ({ cards, nextBefore: null, caughtUp: true, suggestions: null, ...o });

const INBOX_ITEMS = [
  { id: 'comment:1', kind: 'comment', at: NOW - 0.2 * H, title: 'Lena K. commented on your session', detail: '“Nice work on the purple”', href: `/session/${encodeURIComponent(MY_TODAY_ID)}` },
  { id: 'respect:1', kind: 'respect', at: NOW - 1 * H, title: 'Sam R. gave you Respect', detail: null, href: '/feed' },
  { id: 'lost:9', kind: 'wall_taken', at: NOW - 2 * H, title: 'Bo T. took Starboard', detail: '2 more sends take it back', wall: 'Starboard', href: `/?gym=sst&wall=${W.starboard}`, cta: 'Take it back' },
  { id: 'follow:1', kind: 'follow', at: NOW - 5 * H, title: 'Priya N. followed you', detail: null, href: '/climber/u20' },
  { id: 'send:1', kind: 'crew_send', at: NOW - 6 * H, title: 'Sam flashed V4 Purple on Arch', detail: null, wall: 'Arch' },
  { id: 'grade:5', kind: 'friend_grade', at: NOW - 9 * H, title: 'Ana P. sent V5 for the first time', detail: null, href: '/feed' },
  { id: 'set:1', kind: 'new_set', at: NOW - 30 * H, title: 'New set on Zone 7', detail: '12 climbs to scout', wall: 'Zone 7', href: '/?gym=sst' },
  { id: 'reply:1', kind: 'reply', at: NOW - 40 * H, title: 'Bo T. also commented on V4 Purple on Arch', detail: null, href: '/climb/c-arch-1' },
  { id: 'league:1', kind: 'league_week', at: NOW - 3 * 24 * H, title: 'Week ended: you finished 3rd', detail: 'Promoted to Silver', href: '/stack?gym=sst' },
  { id: 'bounty:1', kind: 'bounty_paid', at: NOW - 4 * 24 * H, title: 'Your bounty on Zone 4 paid out', detail: '+40 XP', href: '/?gym=sst' },
];

const climb = (n, o = {}) => ({
  ascentId: `a${n}`, climbId: `c${n}`, clipId: null, at: NOW - 26 * H + n * 600_000, grade: 'V4', hold: 'Purple', holdHex: null,
  wall: 'Arch', flash: false, scored: true, reason: null, ...o,
});

const comment = (id, author, body, hoursAgo, own = false) => ({ id, author, body, at: NOW - hoursAgo * H, own });

const LENA_DETAIL = {
  id: LENA_SESSION_ID, person: LENA, own: false, private: false, gym: 'sst', day: YESTERDAY, startAt: NOW - 27 * H, minutes: 102,
  sends: 9, flashes: 3, hardest: 'V6', piecesTaken: [W.arch, W.z4], pieceNames: ['Arch', 'Zone 4'],
  climbs: [
    climb(1, { grade: 'V6', hold: 'Purple', wall: 'Arch' }),
    climb(2, { grade: 'V5', hold: 'Blue', wall: 'Zone 4', flash: true }),
    climb(3, { grade: 'V5', hold: 'Red', wall: 'Zone 7' }),
    climb(4, { grade: 'V4', hold: 'Green', wall: 'Portside', flash: true }),
    climb(5, { grade: 'V4', hold: 'Yellow', wall: 'Starboard' }),
    climb(6, { grade: 'V3', hold: 'Black', wall: 'Zone 1' }),
    climb(7, { grade: 'V3', hold: 'White', wall: 'Zone 12, the long slab past the cave', flash: true }),
    climb(8, { grade: 'V2', hold: 'Pink', wall: 'Zone 4' }),
    climb(9, { grade: 'V1', hold: 'Orange', wall: 'Zone 1' }),
  ],
  reactions: tally(4),
  comments: [
    comment('c1', SAM, 'That purple on Arch is a sandbag. Strong.', 20),
    comment('c2', ME_P, 'Took me four sessions, nice one', 18, true),
    comment('c3', ANA, 'Beta for the heel hook on Zone 4? I keep slipping off the second move and I have tried it every way I can think of.', 3),
  ],
};

const MY_DETAIL = {
  id: MY_TODAY_ID, person: ME_P, own: true, private: false, gym: 'sst', day: TODAY, startAt: NOW - 6 * H, minutes: 95,
  sends: 6, flashes: 2, hardest: 'V5', piecesTaken: [W.starboard], pieceNames: ['Starboard'],
  climbs: [
    climb(11, { grade: 'V5', hold: 'Blue', wall: 'Zone 4', sentOnTry: 4, note: 'Left heel on the volume, then go.', canMoveDay: false }),
    climb(12, { grade: 'V4', hold: 'Red', wall: 'Starboard', flash: true, sentOnTry: 1, canMoveDay: false }),
    climb(13, { grade: 'V4', hold: 'Green', wall: 'Arch', sentOnTry: 2, canMoveDay: true }),
    climb(14, { grade: 'V3', hold: 'Yellow', wall: 'Zone 7', flash: true, sentOnTry: 1, canMoveDay: true }),
    climb(15, { grade: 'V3', hold: 'Black', wall: 'Portside', scored: false, reason: 'held', canMoveDay: true }),
    climb(16, { grade: 'V2', hold: 'Pink', wall: 'Zone 1', scored: false, reason: 'outside_hours', canMoveDay: true }),
  ],
  tries: 5,
  reactions: tally(3),
  comments: [comment('c9', LENA, 'Nice work on the purple', 0.2)],
};

const MY_SESSIONS = {
  sessions: [
    { gym: 'sst', day: TODAY, start: NOW - 6 * H, end: NOW - 4 * H, sends: 6, flashes: 2, scored: 4, xp: 60, walls: ['Zone 4', 'Starboard', 'Arch', 'Zone 7'], tries: 5,
      climbs: MY_DETAIL.climbs.map(({ holdHex, canMoveDay, note, ...c }) => c) },
  ],
  weeks: [],
};

const pyr = (sends, rows) => ({ sends, flashes: rows.reduce((n, r) => n + r.flashes, 0), hardest: rows[0]?.grade ?? null, rows });
const PYRAMID = {
  d30: pyr(14, [{ grade: 6, sends: 1, flashes: 0 }, { grade: 5, sends: 3, flashes: 1 }, { grade: 4, sends: 6, flashes: 2 }, { grade: 3, sends: 4, flashes: 3 }]),
  d90: pyr(38, [{ grade: 6, sends: 2, flashes: 0 }, { grade: 5, sends: 8, flashes: 1 }, { grade: 4, sends: 14, flashes: 4 }, { grade: 3, sends: 14, flashes: 6 }]),
  all: pyr(96, [{ grade: 7, sends: 1, flashes: 0 }, { grade: 6, sends: 6, flashes: 0 }, { grade: 5, sends: 19, flashes: 3 }, { grade: 4, sends: 34, flashes: 9 }, { grade: 3, sends: 36, flashes: 15 }]),
};
const CLIMBER = (o = {}) => ({
  userId: 'u7', name: 'Lena K.', own: false, privateAccount: false, followable: false, following: true,
  climbing: {
    hardest: 7, hardestFlash: 5, pyramid: PYRAMID,
    sessions: [
      { id: LENA_SESSION_ID, gym: 'sst', day: YESTERDAY, sends: 9, flashes: 3, hardest: 'V6' },
      { id: `u7:sst:${DAYS_AGO(4)}`, gym: 'sst', day: DAYS_AGO(4), sends: 5, flashes: 1, hardest: 'V5' },
      { id: `u7:memorial:${DAYS_AGO(9)}`, gym: 'memorial', day: DAYS_AGO(9), sends: 7, flashes: 2, hardest: 'V5' },
      { id: `u7:sst:${DAYS_AGO(12)}`, gym: 'sst', day: DAYS_AGO(12), sends: 3, flashes: 0, hardest: null },
    ],
  },
  ...o,
});

// ---------- route helpers ----------

const ME_ROUTE = /\/api\/me(\?.*)?$/;
const meWith = (ME, extra) => ({ ...ME, showName: true, privateAccount: false, ...extra });

/** Everything the signed-in social screens read besides their own data. */
async function base(page, json, ME, { checklist = false, inbox = INBOX_ITEMS, unread = 3 } = {}) {
  await page.route(ME_ROUTE, (r) => json(r, meWith(ME)));
  await page.route('**/api/me/checklist', (r) =>
    json(r, checklist ? { show: true, done: { notifications: true, follow: false, climb: true, invite: false } } : { show: false, done: { notifications: false, follow: false, climb: false, invite: false } }),
  );
  await page.route('**/api/me/inbox?*', (r) => json(r, { items: inbox, unread }));
  await page.route('**/api/me/inbox/seen', (r) => json(r, { ok: true }));
  await page.route('**/api/me/following', (r) => json(r, { people: [LENA, SAM, ANA, BO, CY] }));
  await page.route('**/api/me/session-privacy', (r) => json(r, { private: [] }));
  await page.route('**/api/reports/mine', (r) => json(r, { items: [] }));
  await page.route('**/api/reports', (r) => json(r, { ok: true }));
  await page.route('**/api/blocks', (r) => json(r, r.request().method() === 'GET' ? { blocked: [] } : { ok: true }));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  await page.route('**/api/feed/reactions', (r) => json(r, { ok: true }));
  await page.route('**/api/follows/*', (r) => json(r, { ok: true }));
  await page.route('**/api/me/sessions', (r) => json(r, MY_SESSIONS));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/me/profile', (r) => json(r, { error: 'not_mocked_here' }, 404));
}

const feedRoute = (page, json, byView) =>
  page.route('**/api/feed?*', (r) => {
    const view = new URL(r.request().url()).searchParams.get('view') ?? 'following';
    const body = byView[view];
    if (typeof body === 'number') return json(r, { error: 'boom' }, body);
    return json(r, body ?? feedBody([]));
  });

/** Scrolls the element matching `sel` into view inside whatever box scrolls it. */
const reveal = (sel, block = 'start') => async (page) => {
  await page.locator(sel).first().evaluate((el, b) => el.scrollIntoView({ block: b }), block);
  await page.waitForTimeout(300);
};

const sessionUrl = (sid) => `/session/${encodeURIComponent(sid)}`;
const sessionApi = (sid) => {
  const [u, g, d] = sid.split(':');
  return `**/api/sessions/${u}/${g}/${d}`;
};

const PHONE = ['phone'];

export const shots = [
  // ---------- Feed ----------
  {
    name: 'feed-following',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME, { checklist: true });
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
    },
  },
  {
    name: 'feed-following-cards',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
    },
    act: reveal('[data-feed-card="session"]'),
  },
  {
    name: 'feed-together-milestone',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
    },
    act: reveal('[data-feed-card="together"]'),
  },
  {
    name: 'feed-own-raid',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
    },
    act: reveal('[data-feed-card="raid"]', 'center'),
  },
  {
    name: 'feed-night-set-week',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
    },
    act: reveal('[data-feed-card="night"]'),
  },
  {
    name: 'feed-end',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
    },
    act: reveal('[data-feed-end]', 'end'),
  },
  {
    name: 'feed-show-older',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS.slice(0, 3), { caughtUp: false, nextBefore: `${NOW - 4 * H}:x` }) });
    },
    act: reveal('[data-feed-older]', 'end'),
  },
  {
    name: 'feed-gym',
    url: '/feed?view=gym',
    waitFor: '[data-feed-cards]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { gym: feedBody(GYM_CARDS) });
    },
  },
  {
    name: 'feed-crew-none',
    url: '/feed?view=crew',
    waitFor: '[data-crew-join]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, {});
    },
  },
  {
    name: 'feed-empty-suggestions',
    url: '/feed?view=following',
    waitFor: '[data-feed-empty]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME, { checklist: true });
      await feedRoute(page, json, { following: feedBody([], { suggestions: SUGGESTIONS }) });
    },
  },
  {
    name: 'feed-empty-bare',
    url: '/feed?view=gym',
    waitFor: '[data-feed-end]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { gym: feedBody([]) });
    },
  },
  {
    name: 'feed-error',
    url: '/feed?view=following',
    waitFor: '[role="alert"]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: 500 });
    },
  },
  {
    name: 'feed-loading',
    url: '/feed?view=following',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/feed?*', async (r) => {
        await new Promise((res) => setTimeout(res, 6000));
        try {
          await json(r, feedBody(FOLLOWING_CARDS));
        } catch {
          // the context closed first
        }
      });
    },
  },
  {
    name: 'feed-signed-out',
    url: '/feed',
    signedIn: false,
    routes: async (page, { json }) => {
      await feedRoute(page, json, {});
    },
  },
  {
    name: 'feed-post-menu',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
    },
    act: async (page) => {
      await reveal('[data-feed-card="session"][data-feed-card] >> nth=1', 'center')(page);
      await page.locator('[data-feed-card="session"]').nth(1).locator('[data-post-menu]').click();
    },
  },
  {
    name: 'feed-respect-given',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
      // Hold the POST so the optimistic state is what the still shows.
      await page.route('**/api/feed/reactions', async (r) => {
        await new Promise((res) => setTimeout(res, 5000));
        try {
          await json(r, { ok: true });
        } catch {}
      });
    },
    act: async (page) => {
      await reveal('[data-respect]', 'center')(page);
      await page.locator(`[data-respect="${LENA_SESSION_ID}"]`).first().click();
    },
  },
  {
    name: 'feed-respect-failed',
    url: '/feed?view=following',
    waitFor: '[data-feed-cards]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await feedRoute(page, json, { following: feedBody(FOLLOWING_CARDS) });
      await page.route('**/api/feed/reactions', (r) => json(r, { error: 'boom' }, 500));
    },
    act: async (page) => {
      await reveal('[data-respect]', 'center')(page);
      await page.locator(`[data-respect="${LENA_SESSION_ID}"]`).first().click();
      await page.waitForSelector('[role="alert"]');
    },
  },

  // ---------- Session page ----------
  {
    name: 'session-other',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-session-page]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
  },
  {
    name: 'session-other-climbs',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-session-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
    act: reveal('[data-session-climbs]'),
  },
  {
    name: 'session-other-comments',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-session-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
    act: reveal('[data-session-comments]'),
  },
  {
    name: 'session-person-menu',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-person-menu]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
    act: async (page) => {
      await page.locator('[data-person-menu]').first().click();
      await page.waitForSelector('[data-person-sheet]');
    },
  },
  {
    name: 'session-report-climber',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-person-menu]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
    act: async (page) => {
      await page.locator('[data-person-menu]').first().click();
      await page.getByRole('button', { name: 'Report climber' }).click();
      await page.locator('[data-reason="other"]').click();
      await page.getByRole('textbox', { name: 'Note' }).fill('Posting the same comment on every session.');
    },
  },
  {
    name: 'session-report-sent',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-person-menu]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
    act: async (page) => {
      await page.locator('[data-person-menu]').first().click();
      await page.getByRole('button', { name: 'Report climber' }).click();
      await page.locator('[data-reason="harassment"]').click();
      await page.getByRole('button', { name: 'Send' }).click();
      await page.waitForSelector('[data-report-sent]');
    },
  },
  {
    name: 'session-report-failed',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-person-menu]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
      await page.route('**/api/reports', (r) => json(r, { error: 'boom' }, 500));
    },
    act: async (page) => {
      await page.locator('[data-person-menu]').first().click();
      await page.getByRole('button', { name: 'Report climber' }).click();
      await page.locator('[data-reason="spam"]').click();
      await page.getByRole('button', { name: 'Send' }).click();
      await page.waitForSelector('[data-person-sheet] [role="alert"]');
    },
  },
  {
    name: 'session-block-confirm',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-person-menu]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
    act: async (page) => {
      await page.locator('[data-person-menu]').first().click();
      await page.locator('[data-person-sheet]').getByRole('button', { name: 'Block' }).click();
    },
  },
  {
    name: 'session-comment-menu',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-comment-menu]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
    act: async (page) => {
      await reveal('[data-session-comments]')(page);
      await page.locator('[data-comment-menu="c1"]').click();
      await page.waitForSelector('[data-person-sheet]');
    },
  },
  {
    name: 'session-comment-post-failed',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[data-comment-composer]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
      await page.route(`${sessionApi(LENA_SESSION_ID)}/comments`, (r) => json(r, { error: 'boom' }, 500));
    },
    act: async (page) => {
      await reveal('[data-session-comments]')(page);
      await page.getByRole('textbox', { name: 'Add a comment' }).fill('Which shoes were you in?');
      await page.getByRole('button', { name: 'Post' }).click();
      await page.waitForSelector('[data-comment-composer] [role="alert"]');
    },
  },
  {
    name: 'session-comment-focus',
    url: `${sessionUrl(LENA_SESSION_ID)}?comment=1`,
    waitFor: '[data-comment-composer]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, LENA_DETAIL));
    },
  },
  {
    name: 'session-own-today',
    url: sessionUrl(MY_TODAY_ID),
    waitFor: '[data-session-page]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(MY_TODAY_ID), (r) => json(r, MY_DETAIL));
    },
  },
  {
    name: 'session-own-climbs',
    url: sessionUrl(MY_TODAY_ID),
    waitFor: '[data-session-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(MY_TODAY_ID), (r) => json(r, MY_DETAIL));
    },
    act: reveal('[data-session-climbs]'),
  },
  {
    name: 'session-own-ascent-menu',
    url: sessionUrl(MY_TODAY_ID),
    waitFor: '[data-ascent-menu]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(MY_TODAY_ID), (r) => json(r, MY_DETAIL));
    },
    act: async (page) => {
      await reveal('[data-session-climbs]')(page);
      await page.locator('[data-ascent-menu="a13"]').click();
    },
  },
  {
    name: 'session-own-ascent-edit',
    url: sessionUrl(MY_TODAY_ID),
    waitFor: '[data-ascent-menu]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(MY_TODAY_ID), (r) => json(r, MY_DETAIL));
    },
    act: async (page) => {
      await reveal('[data-session-climbs]')(page);
      await page.locator('[data-ascent-menu="a13"]').click();
      await page.getByRole('menuitem', { name: 'Edit' }).click();
      await reveal('[data-ascent-edit]', 'center')(page);
    },
  },
  {
    name: 'session-own-ascent-delete',
    url: sessionUrl(MY_TODAY_ID),
    waitFor: '[data-ascent-menu]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(MY_TODAY_ID), (r) => json(r, MY_DETAIL));
    },
    act: async (page) => {
      await reveal('[data-session-climbs]')(page);
      await page.locator('[data-ascent-menu="a11"]').click();
      await page.getByRole('menuitem', { name: 'Delete' }).click();
      await reveal('[data-ascent-confirm]', 'center')(page);
    },
  },
  {
    name: 'session-own-post-menu',
    url: sessionUrl(MY_TODAY_ID),
    waitFor: '[data-post-menu]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(MY_TODAY_ID), (r) => json(r, MY_DETAIL));
    },
    act: async (page) => {
      await page.locator('[data-post-menu]').click();
    },
  },
  {
    name: 'session-own-private',
    url: sessionUrl(`me:sst:${DAYS_AGO(3)}`),
    waitFor: '[data-session-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(`me:sst:${DAYS_AGO(3)}`), (r) =>
        json(r, { ...MY_DETAIL, id: `me:sst:${DAYS_AGO(3)}`, day: DAYS_AGO(3), private: true, piecesTaken: [], pieceNames: [], comments: [], startAt: NOW - 74 * H }),
      );
    },
  },
  {
    name: 'session-missing',
    url: sessionUrl(`u99:sst:${YESTERDAY}`),
    waitFor: '[data-session-missing]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(`u99:sst:${YESTERDAY}`), (r) => json(r, { error: 'not_found' }, 404));
    },
  },
  {
    name: 'session-error',
    url: sessionUrl(LENA_SESSION_ID),
    waitFor: '[role="alert"]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route(sessionApi(LENA_SESSION_ID), (r) => json(r, { error: 'boom' }, 500));
    },
  },
  {
    name: 'session-signed-out',
    url: sessionUrl(LENA_SESSION_ID),
    signedIn: false,
    viewports: PHONE,
  },

  // ---------- Inbox ----------
  {
    name: 'inbox-list',
    url: '/inbox',
    waitFor: '[data-inbox-list]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
    },
  },
  {
    name: 'inbox-list-lower',
    url: '/inbox',
    waitFor: '[data-inbox-list]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
    },
    act: reveal('[data-inbox-item="league_week"]', 'end'),
  },
  {
    name: 'inbox-empty',
    url: '/inbox',
    waitFor: '[data-inbox-empty]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME, { inbox: [], unread: 0 });
    },
  },
  {
    name: 'inbox-error',
    url: '/inbox',
    waitFor: '[data-retry]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/me/inbox?*', (r) => json(r, { error: 'boom' }, 500));
    },
  },
  {
    name: 'inbox-signed-out',
    url: '/inbox',
    signedIn: false,
    viewports: PHONE,
  },

  // ---------- Climber ----------
  {
    name: 'climber-public',
    url: '/climber/u7',
    waitFor: '[data-climber-page]',
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/climbers/u7', (r) => json(r, CLIMBER()));
    },
  },
  {
    name: 'climber-public-sessions',
    url: '/climber/u7',
    waitFor: '[data-climber-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/climbers/u7', (r) => json(r, CLIMBER()));
    },
    act: reveal('[data-climber-session]', 'center'),
  },
  {
    name: 'climber-stranger',
    url: '/climber/u20',
    waitFor: '[data-climber-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/climbers/u20', (r) => json(r, CLIMBER({ userId: 'u20', name: 'Priya N.', followable: true, following: false })));
    },
  },
  {
    name: 'climber-private',
    url: '/climber/u10',
    waitFor: '[data-climber-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/climbers/u10', (r) => json(r, CLIMBER({ userId: 'u10', name: 'Pia', privateAccount: true, followable: true, following: false, climbing: null })));
    },
  },
  {
    name: 'climber-own',
    url: '/climber/me',
    waitFor: '[data-climber-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/climbers/me', (r) => json(r, CLIMBER({ userId: 'me', name: 'Mat', own: true, followable: false, following: false })));
    },
  },
  {
    name: 'climber-no-sends',
    url: '/climber/u23',
    waitFor: '[data-climber-page]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      const empty = { sends: 0, flashes: 0, hardest: null, rows: [] };
      await page.route('**/api/climbers/u23', (r) =>
        json(r, CLIMBER({ userId: 'u23', name: 'Jo L.', followable: true, following: false, climbing: { hardest: null, hardestFlash: null, pyramid: { d30: empty, d90: empty, all: empty }, sessions: [] } })),
      );
    },
  },
  {
    name: 'climber-missing',
    url: '/climber/u99',
    waitFor: '[data-climber-missing]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/climbers/u99', (r) => json(r, { error: 'not_found' }, 404));
    },
  },
  {
    name: 'climber-error',
    url: '/climber/u7',
    waitFor: '[role="alert"]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      await base(page, json, ME);
      await page.route('**/api/climbers/u7', (r) => json(r, { error: 'boom' }, 500));
    },
  },
  {
    name: 'climber-signed-out',
    url: '/climber/u7',
    signedIn: false,
    viewports: PHONE,
    routes: async (page, { json }) => {
      await page.route('**/api/climbers/u7', (r) => json(r, { error: 'unauthorized' }, 401));
    },
  },
  // A session opened straight from a link (one history entry, as from a push or a shared link), its only climb deleted:
  // SessionPage's "back" fallback navigates to /you.
  {
    name: 'session-delete-last-climb',
    url: sessionUrl(`me:sst:${DAYS_AGO(3)}`),
    waitFor: '[data-ascent-menu]',
    viewports: PHONE,
    routes: async (page, { json, ME }) => {
      // A fresh Playwright tab counts about:blank as an entry; a link opened in a new tab or from a push has one.
      await page.addInitScript(() => Object.defineProperty(History.prototype, 'length', { configurable: true, get: () => 1 }));
      await base(page, json, ME);
      const one = { ...MY_DETAIL, id: `me:sst:${DAYS_AGO(3)}`, day: DAYS_AGO(3), sends: 1, flashes: 0, piecesTaken: [], pieceNames: [], tries: 1, comments: [], climbs: [MY_DETAIL.climbs[0]] };
      let gone = false;
      await page.route(sessionApi(one.id), (r) => (gone ? json(r, { error: 'not_found' }, 404) : json(r, one)));
      await page.route('**/api/me/ascents/*', (r) => {
        gone = true;
        return json(r, { ok: true });
      });
    },
    act: async (page) => {
      const before = await page.evaluate(() => window.history.length);
      await reveal('[data-session-climbs]')(page);
      await page.locator('[data-ascent-menu]').first().click();
      await page.getByRole('menuitem', { name: 'Delete' }).click();
      await page.locator('[data-ascent-confirm] button', { hasText: 'Delete' }).click();
      await page.waitForTimeout(1500);
      console.log(`session-delete-last-climb: history.length before ${before}, now at ${page.url()}`);
    },
  },
];
