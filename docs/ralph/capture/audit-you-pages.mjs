// Audit stills for the pages reached from the You view's rows: Projects, Lists, a list, Settings (every section),
// Delete account, and Progress (the sections it reuses from profile/ and sessions/). Mock data only.
//   RALPH_SERVER=external RALPH_PORT=5401 node scripts/ralph/capture.mjs docs/ralph/capture/audit-you-pages.mjs
export const id = 'audit-you-pages';

const DAY = 864e5;
const NOW = Date.now();
const hang = () => new Promise(() => {}); // a call that never answers: the loading state

// --- Data ---------------------------------------------------------------------------------------------------------
const ME_FULL = {
  id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false },
  kaya: { linked: false }, crewId: null, grade: { consistent: 4, hardest: 6 }, ink: 'aqua', showName: true, privateAccount: false,
  body: { heightCm: 178, reachCm: 183 },
};
const ME_UNFINISHED = { ...ME_FULL, profileComplete: false, birthYear: null };
const ME_CREW = { ...ME_FULL, crewId: 'crew-1' };

const project = (over) => ({ gym: 'sst', setStartedAt: NOW - 12 * DAY, tries: 0, sentOnTry: null, sentAt: null, createdAt: NOW - 20 * DAY, ...over });
const PROJECTS = {
  open: [
    project({ climbId: 'p1', wallId: 'sst-w4497', wall: 'Arch', grade: 'V5', hold: 'Yellow', holdColor: '#fffd38', tries: 7 }),
    project({ climbId: 'p2', wallId: 'sst-w4490', wall: 'Comp Wall 13', grade: 'V6', hold: 'Black', holdColor: '#000000', tries: 3 }),
    project({ climbId: 'p3', wallId: 'sst-w4488', wall: 'Hummingbird 6', grade: 'V4', hold: 'Pink', holdColor: '#fc28fc', tries: 0, setStartedAt: NOW - 3 * DAY }),
    project({ climbId: 'p4', gym: 'memorial', wallId: 'mem-w1', wall: 'Left Wing', grade: 'V5', hold: 'Green', holdColor: '#389867', tries: 2, setStartedAt: null }),
  ],
  sent: [
    project({ climbId: 'p9', wallId: 'sst-w4491', wall: 'Wave Wall 2', grade: 'V5', hold: 'Orange', holdColor: '#fd9827', sentOnTry: 6, sentAt: NOW - 3 * DAY }),
    project({ climbId: 'p10', wallId: 'sst-w4492', wall: 'Pearl', grade: 'V3', hold: 'White', holdColor: '#ffffff', sentOnTry: 1, sentAt: NOW - 9 * DAY }),
  ],
  tries: 18,
};

const MY_LISTS = {
  lists: [
    { id: 'L1', name: 'Arch warm-ups', public: false, count: 5, updatedAt: NOW },
    { id: 'L2', name: 'Comp Wall projects', public: true, count: 4, updatedAt: NOW - DAY },
    { id: 'L3', name: 'Saturday circuit with a long name that wraps past one line', public: false, count: 12, updatedAt: NOW - 2 * DAY },
    { id: 'L4', name: 'Crimps to try', public: true, count: 0, updatedAt: NOW - 3 * DAY },
  ],
};
const item = (climbId, over) => ({ climbId, gymSlug: 'sst', wallId: 'sst-w4497', wallName: 'Arch', grade: 'V4', kind: 'boulder', holdColor: '#fffd38', holdColor2: null, live: true, youSent: false, addedAt: NOW, ...over });
const LIST_OWN = {
  id: 'L1', name: 'Arch warm-ups', public: false, own: true, owner: { id: 'me', name: 'Mat' }, updatedAt: NOW,
  items: [
    item('c1', { grade: 'V3' }),
    item('c2', { grade: 'V2', holdColor: '#fd9827', youSent: true }),
    item('c3', { grade: 'V4', wallName: 'Comp Wall 13', holdColor: '#fc28fc', holdColor2: '#ffffff' }),
    item('old', { grade: 'V2', holdColor: '#389867', live: false }),
    item('m1', { grade: 'V3', gymSlug: 'memorial', wallName: 'Left Wing', holdColor: '#000000' }),
  ],
};
const LIST_PUBLIC = { ...LIST_OWN, id: 'L2', name: 'Comp Wall projects', public: true };
const LIST_READER = { ...LIST_OWN, id: 'L9', name: 'Ada’s Tuesday circuit', public: true, own: false, owner: { id: 'u-ada', name: 'Ada' } };
const LIST_EMPTY = { ...LIST_OWN, id: 'L4', name: 'Crimps to try', public: true, items: [] };

// Progress: 12 weeks with a goal of 3 and a 4-week streak; a pyramid; personal bests; four sessions and an imported day.
const mondays = (() => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 12 }, (_, i) => {
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * (11 - i));
    return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
  });
})();
const addDays = (day, n) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const SESSION_COUNTS = [1, 2, 3, 3, 0, 2, 3, 4, 3, 3, 3, 2];
const weeksData = (goal, counts = SESSION_COUNTS, streak = 4) => ({
  goal,
  nextGoal: null,
  streak,
  bestStreak: 6,
  weeks: mondays.map((weekStart, i) => {
    const sessions = counts[i];
    return {
      weekStart,
      goal,
      sessions,
      met: goal === null ? sessions > 0 : sessions >= goal,
      sessionDays: Array.from({ length: sessions }, (_, k) => ({ day: addDays(weekStart, k * 2), gym: 'sst', ascentIds: [`a${i}-${k}`] })),
      sends: sessions * 4,
      flashes: sessions,
      hardest: sessions ? { grade: 4 + (i % 3), wall: 'Comp Wall 13', day: addDays(weekStart, 0) } : null,
    };
  }),
});
const row = (grade, sends, flashes) => ({ grade, sends, flashes });
const ALL = { sends: 41, flashes: 6, hardest: 6, rows: [row(6, 1, 0), row(5, 3, 1), row(4, 10, 2), row(3, 12, 2), row(2, 8, 1), row(1, 5, 0), row(0, 2, 0)] };
const D90 = { sends: 22, flashes: 3, hardest: 6, rows: [row(6, 1, 0), row(5, 2, 0), row(4, 7, 1), row(3, 8, 2), row(2, 4, 0)] };
const D30 = { sends: 9, flashes: 1, hardest: 5, rows: [row(5, 1, 0), row(4, 3, 1), row(3, 5, 0)] };
const EMPTY_PYR = { sends: 0, flashes: 0, hardest: null, rows: [] };
const best = (value, day, gym = 'sst') => ({ value, previous: value - 1, ascentId: `b-${value}`, at: NOW - 10 * DAY, gym, day });
const PROGRESS = {
  pyramid: { d30: D30, d90: D90, all: ALL },
  bests: { hardestSend: best(6, '2026-11-29'), hardestFlash: best(4, '2026-10-18'), sessionSends: best(14, '2026-11-08'), weekRun: { ...best(9, '2026-11-03'), from: '2026-09-08', to: '2026-11-03' } },
  currentRun: 4,
  wallsSent: [{ gym: 'sst', wall: 'Comp Wall 13' }, { gym: 'sst', wall: 'Hummingbird 6' }, { gym: 'sst', wall: 'Arch' }],
};
const PROGRESS_EMPTY = { pyramid: { d30: EMPTY_PYR, d90: EMPTY_PYR, all: EMPTY_PYR }, bests: { hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: null }, currentRun: 0, wallsSent: [] };
const climb = (wall, n, over = {}) => ({ ascentId: `a-${wall}-${n}`, at: NOW - n * 600e3, grade: 'V3', hold: 'Yellow', wall, flash: false, scored: true, reason: null, ...over });
const SESSIONS = {
  sessions: [
    { gym: 'sst', day: addDays(mondays[11], 2), start: NOW - 3 * 3600e3, end: NOW - 3600e3, sends: 5, flashes: 1, scored: 4, xp: 240, tries: 7, walls: ['Comp Wall 13', 'Hummingbird 6'],
      climbs: [climb('Comp Wall 13', 1, { grade: 'V6', sentOnTry: 5 }), climb('Comp Wall 13', 2, { grade: 'V4', flash: true, sentOnTry: 1 }), climb('Hummingbird 6', 3, { grade: 'V3', sentOnTry: 2 }), climb('Hummingbird 6', 4), climb('Hummingbird 6', 5, { scored: false, reason: 'stale' })] },
    { gym: 'sst', day: mondays[11], start: 1, end: 2, sends: 3, flashes: 0, scored: 3, xp: 120, tries: 2, walls: ['Arch'], climbs: [climb('Arch', 1), climb('Arch', 2), climb('Arch', 3)] },
    { gym: 'memorial', day: addDays(mondays[10], 4), start: 1, end: 2, sends: 2, flashes: 0, scored: 0, xp: 0, tries: 0, walls: ['Left Wing'], climbs: [climb('Left Wing', 1, { scored: false, reason: 'game_off' }), climb('Left Wing', 2, { scored: false, reason: 'game_off' })] },
    { gym: 'sst', day: addDays(mondays[10], 1), start: 1, end: 2, sends: 0, flashes: 0, scored: 0, xp: 0, tries: 6, walls: ['Wave Wall 2'], climbs: [] },
  ],
  weeks: mondays.slice(4).map((weekStart, i) => ({ weekStart, sends: [2, 5, 0, 8, 3, 6, 4, 14][i] })),
  imported: [{ day: '2026-08-14', sends: 6, flashes: 2, hardest: 'V5', climbs: [{ id: 'im1', grade: 'V5', flash: false, stars: 4, note: 'Kaya log' }, { id: 'im2', grade: 'V3', flash: true, stars: null, note: null }] }],
  importedMoreDays: 41,
};
const SESSIONS_EMPTY = { sessions: [], weeks: mondays.slice(4).map((weekStart) => ({ weekStart, sends: 0 })) };

const CREW = {
  id: 'crew-1', name: 'Tuesday Crimpers', inviteCode: 'K7Q2MX', ink: 'orange', score: 12,
  members: [
    { userId: 'me', displayName: 'Mat', held: 3, you: true, floor: 2 },
    { userId: 'u-ada', displayName: 'Ada', held: 5, you: false, floor: 3 },
    { userId: 'u-bo', displayName: 'Bo', held: 0, you: false, floor: 1 },
  ],
  heldWalls: [{ wall: 'Arch', tier: 'CORE', by: 'Mat', userId: 'me' }, { wall: 'Pearl', tier: 'CORE', by: 'Ada', userId: 'u-ada' }],
  feed: [],
};

// --- Mocks --------------------------------------------------------------------------------------------------------
/** The reads every page here can make. Shots add or override after calling this. */
async function base(page, json, o = {}) {
  const me = o.me === undefined ? ME_FULL : o.me;
  if (me !== 'harness') {
    await page.route(/\/api\/me(\?.*)?$/, (r) =>
      typeof me === 'number' ? json(r, { error: 'boom' }, me) : me === null ? json(r, { error: 'unauthorized' }, 401) : json(r, me),
    );
  }
  await page.route('**/api/me/projects', (r) => (o.projects === 'hang' ? hang() : typeof o.projects === 'number' ? json(r, { error: 'boom' }, o.projects) : json(r, o.projects ?? PROJECTS)));
  await page.route('**/api/me/lists*', (r) => (o.lists === 'hang' ? hang() : typeof o.lists === 'number' ? json(r, { error: 'boom' }, o.lists) : json(r, o.lists ?? MY_LISTS)));
  await page.route('**/api/lists/*', (r) => {
    const lid = decodeURIComponent(new URL(r.request().url()).pathname.split('/')[3]);
    if (typeof o.list === 'number') return json(r, { error: 'boom' }, o.list);
    const map = { L1: LIST_OWN, L2: LIST_PUBLIC, L9: LIST_READER, L4: LIST_EMPTY };
    return map[lid] ? json(r, map[lid]) : json(r, { error: 'not_found' }, 404);
  });
  await page.route('**/api/me/progress', (r) => (o.progress === 'hang' ? hang() : typeof o.progress === 'number' ? json(r, { error: 'boom' }, o.progress) : json(r, o.progress ?? PROGRESS)));
  await page.route('**/api/me/weeks', (r) => (o.weeks === 'hang' ? hang() : typeof o.weeks === 'number' ? json(r, { error: 'boom' }, o.weeks) : json(r, o.weeks ?? weeksData(3))));
  await page.route('**/api/me/sessions', (r) => (o.sessions === 'hang' ? hang() : typeof o.sessions === 'number' ? json(r, { error: 'boom' }, o.sessions) : json(r, o.sessions ?? SESSIONS)));
  await page.route('**/api/me/session-privacy', (r) => json(r, { private: [`me:sst:${mondays[11]}`] }));
  await page.route('**/api/me/following', (r) =>
    json(r, { people: [{ userId: 'u-ada', name: 'Ada', ink: 'pink', grade: 'V5', followable: true, following: true }, { userId: 'u-cy', name: 'Cy Lin', ink: null, grade: 'V3', followable: true, following: true }] }),
  );
  await page.route('**/api/blocks', (r) => json(r, { blocked: [{ userId: 'u-zed', displayName: 'Zed' }] }));
  await page.route('**/api/me/imports', (r) => json(r, { imports: [{ id: 'i1', at: NOW - 20 * DAY, added: 143 }] }));
  await page.route('**/api/crews/mine*', (r) => (o.crew ? json(r, o.crew) : json(r, { error: 'not_in_crew' }, 404)));
  await page.route('**/api/setter/me', (r) => json(r, { email: 'mat@example.com', gyms: o.setter ? [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] : [] }));
  await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 0 }));
  await page.route('**/api/me/checklist', (r) => json(r, { show: false, done: { notifications: false, follow: false, climb: false, invite: false } }));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: '2026-12-14' }));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/me/profile', (r) => json(r, { level: 7, xp: 3120, wallMap: true, xpToNext: 480, styles: { SLAB: 27, CRIMP: 12, OVERHANG: 41, COMPRESSION: 6, DYNAMIC: 3 }, titles: [], banners: [], faNames: [], faRights: [], history: [] }));
  await page.route('**/api/me/dna', (r) => json(r, { state: 'no_cap', cap: null, taggedSends: 0, style: null, top: [], skills: [], links: [], halves: [] }));
  await page.route('**/api/push/key', (r) => json(r, { key: 'BExampleKey' }));
}

// --- In-page audit: printed to the terminal, not saved ---------------------------------------------------------------
async function audit(page, label) {
  const r = await page.evaluate(() => {
    const out = { small: [], tiny: [], indigo: [], big: [] };
    const vis = (el) => {
      const b = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
    };
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 34);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walker.nextNode()) {
      const t = walker.currentNode;
      const el = t.parentElement;
      if (!el || seen.has(el) || !t.textContent.trim()) continue;
      seen.add(el);
      if (!vis(el) || el.closest('[aria-hidden="true"]:not(svg)')?.closest('nav')) continue;
      let fs = parseFloat(getComputedStyle(el).fontSize);
      const svg = el.closest('svg');
      if (svg && svg.viewBox?.baseVal?.width) fs = (fs * svg.getBoundingClientRect().width) / svg.viewBox.baseVal.width;
      if (fs < 11.95) out.small.push(`${fs.toFixed(1)}px "${t.textContent.trim().slice(0, 30)}"`);
      const w = getComputedStyle(el).fontWeight;
      if (fs >= 20) out.big.push(`${Math.round(fs)}px/${w} "${t.textContent.trim().slice(0, 26)}"`);
    }
    for (const el of document.querySelectorAll('a[href], button, [role=button], [role=switch], [role=radio], [role=tab], input:not([type=hidden]), select, textarea, summary')) {
      if (!vis(el) || el.closest('.vekt-shell-tabs')) continue;
      const b = el.getBoundingClientRect();
      if (b.width < 43.5 || b.height < 43.5) out.tiny.push(`${Math.round(b.width)}x${Math.round(b.height)} ${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''} "${name(el)}"`);
    }
    const IND = ['rgb(124, 31, 255)', 'rgb(179, 139, 255)', 'rgb(111, 0, 255)', 'rgb(90, 0, 209)'];
    for (const el of document.querySelectorAll('main *, [role=dialog] *, [role=dialog]')) {
      if (!vis(el)) continue;
      const s = getComputedStyle(el);
      const checks = [['color', s.color], ['bg', s.backgroundColor], ['fill', s.fill], ['stroke', s.stroke], ['shadow', s.boxShadow]];
      if (parseFloat(s.borderTopWidth) > 0 || parseFloat(s.borderBottomWidth) > 0) checks.push(['border', `${s.borderTopColor} ${s.borderBottomColor}`]);
      if (parseFloat(s.outlineWidth) > 0 && s.outlineStyle !== 'none') checks.push(['outline', s.outlineColor]);
      for (const [k, v] of checks) {
        if (v && IND.some((c) => v.includes(c))) {
          out.indigo.push(`${k} <${el.tagName.toLowerCase()}> "${name(el).slice(0, 24)}"`);
          break;
        }
      }
    }
    const uniq = (a) => [...new Set(a)];
    return { small: uniq(out.small), tiny: uniq(out.tiny), indigo: uniq(out.indigo).slice(0, 14), big: uniq(out.big).slice(0, 10) };
  });
  const vw = page.viewportSize()?.width;
  console.log(`\nAUDIT ${label}@${vw}`);
  if (r.small.length) console.log(`  under 12px: ${r.small.join(' | ')}`);
  if (r.tiny.length) console.log(`  under 44px: ${r.tiny.join(' | ')}`);
  if (r.indigo.length) console.log(`  indigo: ${r.indigo.join(' | ')}`);
  if (r.big.length) console.log(`  big text: ${r.big.join(' | ')}`);
}

/** Scroll the screen's own scroller so `selector` sits at the top. */
const scrollTo = (selector, nth = 0) => async (page) => {
  await page.evaluate(
    ([sel, n]) => {
      const el = [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().height > 0)[n];
      el?.scrollIntoView({ block: 'start' });
    },
    [selector, nth],
  );
};
const heading = (text) => async (page) => {
  await page.evaluate((t) => {
    const h = [...document.querySelectorAll('main h2, main h3')].find((e) => e.textContent.trim() === t);
    h?.scrollIntoView({ block: 'start' });
  }, text);
};
const withAudit = (label, act) => async (page) => {
  if (act) await act(page);
  await new Promise((r) => setTimeout(r, 400));
  await audit(page, label);
};

// --- Shots --------------------------------------------------------------------------------------------------------
const SHOTS = [
  // Projects
  { name: 'projects', url: '/projects', waitFor: '[data-projects]', routes: (p, { json }) => base(p, json), act: withAudit('projects') },
  { name: 'projects-empty', url: '/projects', waitFor: '[data-projects-empty]', routes: (p, { json }) => base(p, json, { projects: { open: [], sent: [], tries: 0 } }), act: withAudit('projects-empty') },
  { name: 'projects-error', url: '/projects', routes: (p, { json }) => base(p, json, { projects: 500 }), act: withAudit('projects-error') },
  { name: 'projects-loading', url: '/projects', routes: (p, { json }) => base(p, json, { projects: 'hang' }) },
  { name: 'projects-signedout', url: '/projects', signedIn: false, routes: (p, { json }) => base(p, json, { me: null }) },
  { name: 'projects-me-error', url: '/projects', routes: (p, { json }) => base(p, json, { me: 500 }) },
  { name: 'projects-unfinished', url: '/projects', viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: ME_UNFINISHED }) },
  // A project row opens its wall on the map (map-first on).
  {
    name: 'projects-tap-row', url: '/projects', viewports: ['phone'], waitFor: '[data-projects]', routes: (p, { json }) => base(p, json),
    act: async (page) => {
      await page.locator('[data-project="p1"] a').click();
      await new Promise((r) => setTimeout(r, 2500));
      console.log(`\nprojects-tap-row: url after tap = ${page.url()}`);
    },
  },

  // Lists
  { name: 'lists', url: '/lists', waitFor: '[data-lists]', routes: (p, { json }) => base(p, json), act: withAudit('lists') },
  { name: 'lists-new', url: '/lists', waitFor: '[data-new-list]', routes: (p, { json }) => base(p, json), act: withAudit('lists-new', (page) => page.locator('[data-new-list]').click()) },
  { name: 'lists-empty', url: '/lists', waitFor: '[data-lists-empty]', routes: (p, { json }) => base(p, json, { lists: { lists: [] } }), act: withAudit('lists-empty') },
  { name: 'lists-error', url: '/lists', routes: (p, { json }) => base(p, json, { lists: 500 }) },
  { name: 'lists-loading', url: '/lists', routes: (p, { json }) => base(p, json, { lists: 'hang' }) },
  { name: 'lists-signedout', url: '/lists', signedIn: false, routes: (p, { json }) => base(p, json, { me: null }) },
  { name: 'lists-me-error', url: '/lists', viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: 500 }) },

  // One list
  { name: 'list-own', url: '/lists/L1', waitFor: '[data-list-page]', routes: (p, { json }) => base(p, json), act: withAudit('list-own') },
  { name: 'list-own-public', url: '/lists/L2', waitFor: '[data-list-page]', viewports: ['phone'], routes: (p, { json }) => base(p, json), act: withAudit('list-own-public') },
  { name: 'list-rename', url: '/lists/L1', waitFor: '[data-list-page]', viewports: ['phone'], routes: (p, { json }) => base(p, json), act: withAudit('list-rename', (page) => page.getByRole('button', { name: 'Rename' }).click()) },
  { name: 'list-delete', url: '/lists/L1', waitFor: '[data-list-page]', viewports: ['phone'], routes: (p, { json }) => base(p, json), act: withAudit('list-delete', (page) => page.locator('[data-list-controls]').getByRole('button', { name: 'Delete' }).click()) },
  { name: 'list-empty', url: '/lists/L4', waitFor: '[data-list-page]', viewports: ['phone'], routes: (p, { json }) => base(p, json) },
  { name: 'list-reader', url: '/lists/L9', waitFor: '[data-list-page]', routes: (p, { json }) => base(p, json), act: withAudit('list-reader') },
  { name: 'list-report', url: '/lists/L9', waitFor: '[data-list-report]', routes: (p, { json }) => base(p, json), act: withAudit('list-report', (page) => page.getByRole('button', { name: 'Report this list' }).click()) },
  { name: 'list-missing', url: '/lists/LX', waitFor: '[data-list-missing]', routes: (p, { json }) => base(p, json) },
  { name: 'list-error', url: '/lists/L1', viewports: ['phone'], routes: (p, { json }) => base(p, json, { list: 500 }) },
  { name: 'list-signedout', url: '/lists/L1', signedIn: false, viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: null }) },

  // Settings, top to bottom (the stills are one screen tall, so each section gets its own)
  { name: 'settings', url: '/settings', waitFor: 'form[aria-label="Display name"]', routes: (p, { json }) => base(p, json), act: withAudit('settings-top') },
  { name: 'settings-height', url: '/settings', waitFor: 'form[aria-label="Display name"]', routes: (p, { json }) => base(p, json), act: withAudit('settings-height', heading('Your name')) },
  { name: 'settings-crew', url: '/settings', waitFor: 'form[aria-label="Display name"]', routes: (p, { json }) => base(p, json), act: withAudit('settings-crew', heading('Crew')) },
  { name: 'settings-privacy', url: '/settings', waitFor: 'form[aria-label="Display name"]', routes: (p, { json }) => base(p, json), act: withAudit('settings-privacy', heading('Privacy')) },
  { name: 'settings-notifications', url: '/settings', waitFor: 'form[aria-label="Display name"]', routes: (p, { json }) => base(p, json), act: withAudit('settings-notifications', heading('Notifications')) },
  { name: 'settings-data', url: '/settings', waitFor: 'form[aria-label="Display name"]', routes: (p, { json }) => base(p, json), act: withAudit('settings-data', heading('Your data')) },
  { name: 'settings-account', url: '/settings', waitFor: '[data-settings-account]', routes: (p, { json }) => base(p, json, { setter: true }), act: withAudit('settings-account', scrollTo('[data-settings-account]')) },
  { name: 'settings-in-crew', url: '/settings', waitFor: '[data-roster]', viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: ME_CREW, crew: CREW }), act: withAudit('settings-in-crew', heading('Crew')) },
  { name: 'settings-signedout', url: '/settings', signedIn: false, routes: (p, { json }) => base(p, json, { me: null }), act: withAudit('settings-signedout') },
  { name: 'settings-unfinished', url: '/settings', viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: ME_UNFINISHED, setter: true }) },
  { name: 'settings-error', url: '/settings', viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: 500 }) },

  // Delete account
  { name: 'delete', url: '/settings/delete', routes: (p, { json }) => base(p, json), act: withAudit('delete') },
  { name: 'delete-signedout', url: '/settings/delete', signedIn: false, viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: null }) },
  { name: 'delete-unfinished', url: '/settings/delete', viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: ME_UNFINISHED }) },
  { name: 'delete-me-error', url: '/settings/delete', viewports: ['phone'], routes: (p, { json }) => base(p, json, { me: 500 }) },

  // Progress (the sections reused from profile/ and sessions/)
  { name: 'progress', url: '/profile?page=progress', waitFor: '[data-week-chart]', routes: (p, { json }) => base(p, json), act: withAudit('progress-top') },
  { name: 'progress-path', url: '/profile?page=progress', waitFor: '[data-grade-path]', routes: (p, { json }) => base(p, json), act: withAudit('progress-path', scrollTo('[data-grade-path]')) },
  { name: 'progress-pyramid', url: '/profile?page=progress', waitFor: '[data-pyramid]', routes: (p, { json }) => base(p, json), act: withAudit('progress-pyramid', scrollTo('[data-pyramid]')) },
  { name: 'progress-bests', url: '/profile?page=progress', waitFor: '[data-bests]', routes: (p, { json }) => base(p, json), act: withAudit('progress-bests', scrollTo('[data-bests]')) },
  { name: 'progress-sessions', url: '/profile?page=progress', waitFor: '[data-sessions]', routes: (p, { json }) => base(p, json), act: withAudit('progress-sessions', scrollTo('#you-sessions')) },
  { name: 'progress-imported', url: '/profile?page=progress', waitFor: '[data-imported-days]', viewports: ['phone'], routes: (p, { json }) => base(p, json), act: withAudit('progress-imported', scrollTo('[data-imported-days]')) },
  { name: 'progress-goal', url: '/profile?page=progress', waitFor: '[data-goal-open]', routes: (p, { json }) => base(p, json), act: withAudit('progress-goal', (page) => page.locator('[data-goal-open]').click()) },
  { name: 'progress-past-week', url: '/profile?page=progress', waitFor: '[data-week-chart]', viewports: ['phone'], routes: (p, { json }) => base(p, json), act: withAudit('progress-past-week', (page) => page.locator('[data-week-chart] g[role=button]').nth(7).click()) },
  { name: 'progress-nogoal', url: '/profile?page=progress', waitFor: '[data-week-chart]', viewports: ['phone'], routes: (p, { json }) => base(p, json, { weeks: weeksData(null, SESSION_COUNTS, 6) }) },
  { name: 'progress-empty', url: '/profile?page=progress', waitFor: '[data-you-progress]', routes: (p, { json }) => base(p, json, { weeks: weeksData(null, Array(12).fill(0), 0), progress: PROGRESS_EMPTY, sessions: SESSIONS_EMPTY }), act: withAudit('progress-empty') },
  { name: 'progress-error', url: '/profile?page=progress', waitFor: '[data-you-progress]', routes: (p, { json }) => base(p, json, { weeks: 500, progress: 500, sessions: 500 }), act: withAudit('progress-error') },
  { name: 'progress-loading', url: '/profile?page=progress', waitFor: '[data-you-progress]', viewports: ['phone'], routes: (p, { json }) => base(p, json, { weeks: 'hang', progress: 'hang', sessions: 'hang' }) },
  // Weeks arrive after the rest: the module pops in above the grade path (layout shift check).
  {
    name: 'progress-late-weeks', url: '/profile?page=progress', waitFor: '[data-grade-path]', viewports: ['phone'],
    routes: async (p, { json }) => {
      await base(p, json);
      await p.route('**/api/me/weeks', async (r) => {
        await new Promise((res) => setTimeout(res, 2500));
        try {
          await json(r, weeksData(3));
        } catch {
          /* the page may be gone */
        }
      });
    },
    act: async (page) => {
      const before = await page.evaluate(() => document.querySelector('[data-grade-path]')?.getBoundingClientRect().top);
      await new Promise((r) => setTimeout(r, 2600));
      const after = await page.evaluate(() => document.querySelector('[data-grade-path]')?.getBoundingClientRect().top);
      console.log(`\nprogress-late-weeks: grade path top before weeks = ${before}, after = ${after}`);
    },
  },
  // Signed out on the Progress page, and Back round-trips: open a page the way a climber does, press Back, log where it lands.
  { name: 'progress-signedout', url: '/profile?page=progress', signedIn: false, routes: (p, { json }) => base(p, json, { me: null }), act: withAudit('progress-signedout') },
  {
    name: 'back-from-projects', url: '/profile?page=progress', viewports: ['phone'], waitFor: '[data-you-row="projects"]', routes: (p, { json }) => base(p, json),
    act: async (page) => {
      await page.locator('[data-you-row="projects"]').click();
      await page.waitForSelector('[data-projects]', { timeout: 5000 });
      const mid = page.url();
      await page.getByRole('button', { name: 'Back' }).click();
      await page.waitForTimeout(900);
      console.log(`\nback-from-projects: from /profile?page=progress -> ${mid} -> Back -> ${page.url()}`);
    },
  },
  {
    name: 'back-from-list', url: '/lists', viewports: ['phone'], waitFor: '[data-lists]', routes: (p, { json }) => base(p, json),
    act: async (page) => {
      await page.locator('[data-lists] a[href^="/lists/"]').first().click();
      await page.waitForSelector('[data-list-page]', { timeout: 5000 });
      const mid = page.url();
      await page.getByRole('button', { name: 'Back' }).click();
      await page.waitForTimeout(900);
      console.log(`\nback-from-list: from /lists -> ${mid} -> Back -> ${page.url()}`);
    },
  },
  {
    name: 'back-from-settings', url: '/profile', viewports: ['phone'], waitFor: '[data-you-row="settings"]', routes: (p, { json }) => base(p, json),
    act: async (page) => {
      await page.locator('[data-you-row="settings"]').click();
      await page.waitForSelector('form[aria-label="Display name"]', { timeout: 5000 });
      const mid = page.url();
      await page.getByRole('button', { name: 'Back' }).click();
      await page.waitForTimeout(900);
      console.log(`\nback-from-settings: from /profile -> ${mid} -> Back -> ${page.url()}`);
    },
  },
];
// ONLY=name,name runs just those shots (for re-checks without the full run).
export const shots = process.env.ONLY ? SHOTS.filter((s) => process.env.ONLY.split(',').includes(s.name)) : SHOTS;
