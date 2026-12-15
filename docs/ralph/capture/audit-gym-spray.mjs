// Audit stills for the Gym page (/gym/sst) and the spray walls (the Stōkt rebuild). Mock API only: shapes follow
// packages/shared/src/{gymPage,spray,sprayBrowse,sprayLists,sprayProblems,spraySocial,sprayReset,sprayHolds,sprayLeaderboard}.ts
// (most are z.strictObject, so an extra key renders the screen's error state) and the e2e specs gym-page / spray-*.
//   RALPH_SERVER=external RALPH_PORT=5401 node scripts/ralph/capture.mjs docs/ralph/capture/audit-gym-spray.mjs [names...]
// Each shot's act also logs "[measure name@width]" lines: tap targets under 44 px, text under 12 px, indigo paint, h1/h2 weights.
export const id = 'audit-gym-spray';

const NOW = Date.now();
const DAY = 86_400_000;
const day = (t) => new Date(t).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- a spray wall photo, drawn once in the page (plywood, panel seams, T-nuts, coloured holds) ----------
const PW = 1200;
const PH = 900;
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PALETTE = ['#1d1d1f', '#efeee9', '#2f6fd6', '#f2c230', '#d93a3a', '#2f9e5b', '#8a4fd1', '#f08a2c', '#e85aa8', '#7c7c80', '#22b3a7'];
const holdId = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const clamp = (v) => Math.min(0.998, Math.max(0.002, v));
const HOLDS = (() => {
  const r = rng(40);
  const out = [];
  for (let row = 0; row < 9; row++)
    for (let col = 0; col < 11; col++) {
      if (r() < 0.14) continue;
      const cx = 58 + col * 108 + (r() - 0.5) * 56;
      const cy = 52 + row * 99 + (r() - 0.5) * 46;
      const R = 13 + r() * 22;
      const pts = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + (r() - 0.5) * 0.4;
        const rr = R * (0.7 + r() * 0.5);
        pts.push([+clamp((cx + Math.cos(a) * rr) / PW).toFixed(4), +clamp((cy + Math.sin(a) * rr * 0.85) / PH).toFixed(4)]);
      }
      out.push({ id: holdId(out.length + 1), points: pts, color: PALETTE[Math.floor(r() * PALETTE.length)], cx: cx / PW, cy: cy / PH });
    }
  return out;
})();

let JPEG = null;
async function wallJpeg(page) {
  if (JPEG) return JPEG;
  const dataUrl = await page.evaluate(
    ([w, h, holds]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#c9a57c');
      grd.addColorStop(1, '#b58c60');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      // grain
      for (let i = 0; i < 900; i++) {
        g.strokeStyle = `rgba(90,60,30,${0.03 + Math.random() * 0.05})`;
        g.lineWidth = 1;
        const y = Math.random() * h;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 3);
        g.stroke();
      }
      // panel seams
      g.strokeStyle = 'rgba(60,40,20,0.55)';
      g.lineWidth = 3;
      for (const x of [300, 600, 900]) (g.beginPath(), g.moveTo(x, 0), g.lineTo(x, h), g.stroke());
      for (const y of [300, 600]) (g.beginPath(), g.moveTo(0, y), g.lineTo(w, y), g.stroke());
      // T-nuts
      g.fillStyle = 'rgba(40,30,20,0.6)';
      for (let x = 25; x < w; x += 50) for (let y = 25; y < h; y += 50) (g.beginPath(), g.arc(x, y, 3, 0, Math.PI * 2), g.fill());
      // holds
      for (const hd of holds) {
        g.beginPath();
        hd.points.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
        g.closePath();
        g.fillStyle = hd.color;
        g.shadowColor = 'rgba(0,0,0,0.45)';
        g.shadowBlur = 8;
        g.shadowOffsetY = 4;
        g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(0,0,0,0.35)';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.beginPath();
        g.arc(hd.cx * w - 4, hd.cy * h - 5, 5, 0, Math.PI * 2);
        g.fill();
      }
      return c.toDataURL('image/jpeg', 0.86);
    },
    [PW, PH, HOLDS],
  );
  JPEG = Buffer.from(dataUrl.split(',')[1], 'base64');
  return JPEG;
}

// ---------- spray data ----------
const WALL40 = '11111111-1111-4111-8111-111111111111';
const WALL25 = '22222222-2222-4222-8222-222222222222';
const PHOTO40 = '33333333-3333-4333-8333-333333333333';
const PHOTO25 = '44444444-4444-4444-8444-444444444444';
const PAST40 = '55555555-5555-4555-8555-555555555555';
const photo = (id, version = 2) => ({ id, width: PW, height: PH, version });
const wall40 = (over = {}) => ({ id: WALL40, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: photo(PHOTO40), ...over });
const wall25 = (over = {}) => ({ id: WALL25, name: 'Kids board', angleDeg: 25, symmetric: true, status: 'published', photo: photo(PHOTO25, 1), ...over });

const pid = (i) => `aaaaaaaa-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
const LENA = { userId: 'u2', name: 'Lena R' };
const SAM = { userId: 'u3', name: 'Sam K' };
const MAT = { userId: 'me', name: 'Mat' };
const THEO = { userId: 'u4', name: 'Theo Park' };
const PRIYA = { userId: 'u5', name: 'Priya N' };
const NAMES = ['Night Shift', 'Crimp Line', 'Pinch Me', 'Cowboy Up', 'Big Moves Only', 'Tension Sheet', 'Left Hand Rules', 'The Sloper One', 'Heel Yeah', 'Matchstick', 'Drop Knee Diaries', 'Campus Kid', 'Red Eye', 'Foot Follows', 'Swing Set', 'Tiny Edges'];
const GRADES = [6, 4, 5, 3, 7, 6, 2, 5, 4, 8, 3, 9, 5, 1, 6, null];
const SETTERS = [LENA, SAM, MAT, THEO, PRIYA, LENA, null, SAM, PRIYA, THEO, MAT, LENA, SAM, PRIYA, THEO, LENA];
const FOOT = [{ key: 'marked', text: null }, { key: 'any', text: null }, { key: 'follow', text: null }, { key: 'marked', text: null }, { key: 'custom', text: 'Kickboard any' }];

/** A climb through the holds: 2 starts low, 5 hands going up, 2 feet, 1 finish at the top. */
function line(i) {
  const r = rng(100 + i);
  const pick = (pool, n, used) => {
    const out = [];
    const left = pool.filter((h) => !used.has(h.id));
    while (out.length < n && left.length) {
      const h = left.splice(Math.floor(r() * left.length), 1)[0];
      used.add(h.id);
      out.push(h);
    }
    return out;
  };
  const used = new Set();
  const band = (lo, hi) => HOLDS.filter((h) => h.cy >= lo && h.cy < hi);
  return [
    ...pick(band(0.62, 0.8), 2, used).map((h) => ({ h, r: 'start' })),
    ...pick(band(0.15, 0.62), 5, used).map((h) => ({ h, r: 'hand' })),
    ...pick(band(0.8, 1), 2, used).map((h) => ({ h, r: 'foot' })),
    ...pick(band(0, 0.15), 1, used).map((h) => ({ h, r: 'finish' })),
  ];
}
const LETTER = { start: 's', hand: 'h', foot: 'f', finish: 't' };

const card = (i, over = {}) => {
  const ln = line(i);
  return {
    id: pid(i),
    name: NAMES[i % NAMES.length],
    grade: GRADES[i % GRADES.length],
    footRule: FOOT[i % FOOT.length],
    tags: [],
    status: 'published',
    hidden: false,
    own: SETTERS[i % SETTERS.length]?.userId === 'me',
    setter: SETTERS[i % SETTERS.length],
    publishedAt: NOW - (i * 3 + 1) * DAY,
    updatedAt: NOW - (i * 3 + 1) * DAY,
    holds: ln.map(({ h, r }) => `${LETTER[r]}${h.id}`).join(','),
    gone: 0,
    sends: [9, 21, 4, 33, 2, 7, 45, 11, 6, 1, 18, 0, 5, 27, 3, 0][i % 16],
    likes: [14, 30, 3, 41, 2, 9, 12, 8, 5, 1, 7, 0, 4, 19, 2, 0][i % 16],
    comments: [3, 5, 0, 2, 0, 1, 0, 4, 0, 0, 1, 0, 0, 2, 0, 0][i % 16],
    sent: [false, true, false, true, false, false, true, true, false, false, true, false, false, true, false, false][i % 16],
    liked: [true, true, false, false, false, true, false, false, false, false, true, false, false, false, false, false][i % 16],
    benchmark: i === 1 || i === 3,
    ...over,
  };
};
const CARDS = Array.from({ length: 16 }, (_, i) => card(i));

const problem = (i, over = {}) => {
  const c = CARDS[i];
  return {
    id: c.id,
    version: 1,
    name: c.name,
    grade: c.grade,
    footRule: c.footRule,
    description: i === 0 ? 'Start matched on the two blue jugs. No dyno at the top: reach it.' : null,
    tags: i === 0 ? ['holds-crimp', 'terrain-overhang', 'movement-heel-hook'] : [],
    status: 'published',
    createdAt: c.publishedAt - DAY,
    updatedAt: c.updatedAt,
    publishedAt: c.publishedAt,
    wall: { id: WALL40, name: '40° wall', angleDeg: 40 },
    gym: { slug: 'sst', name: 'Silver Street' },
    photo: { id: PHOTO40, width: PW, height: PH, version: 2, current: true, replacedAt: null },
    setter: c.setter,
    own: c.own,
    canEdit: c.own,
    canEditHolds: c.own,
    canHide: false,
    canDelete: c.own,
    hidden: false,
    benchmark: c.benchmark,
    holds: line(i).map(({ h, r }) => ({ id: h.id, role: r, points: h.points, removed: false })),
    ...over,
  };
};

const social = (sent) => ({
  you: {
    logs: sent ? [{ id: 'log1', clientId: 'bbbbbbbb-0000-4000-8000-000000000001', result: 'send', tries: 3, day: day(NOW - 2 * DAY), at: NOW - 2 * DAY, note: null }] : [],
    sent,
    flashed: false,
    liked: true,
    vote: sent ? 6 : null,
    canVote: sent,
  },
  sends: 9,
  likes: 14,
  comments: 3,
  crowd: { grade: 6, votes: 7, spread: [{ grade: 5, n: 2 }, { grade: 6, n: 4 }, { grade: 7, n: 1 }] },
  history: [{ grade: 6, at: NOW - 30 * DAY }],
});
const ACTIVITY = {
  items: [
    { id: 'a1', person: LENA, result: 'flash', tries: null, day: day(NOW - DAY), first: true },
    { id: 'a2', person: SAM, result: 'send', tries: 4, day: day(NOW - 2 * DAY), first: false },
    { id: 'a3', person: { userId: null, name: 'A climber' }, result: 'send', tries: 2, day: day(NOW - 5 * DAY), first: false },
    { id: 'a4', person: PRIYA, result: 'send', tries: null, day: day(NOW - 9 * DAY), first: false },
  ],
  nextCursor: null,
};
const COMMENTS = {
  items: [
    { id: 'c1', author: SAM, body: 'Left heel on the pinch makes the crux go.', at: NOW - 2 * DAY, editedAt: null, own: false },
    { id: 'c2', author: PRIYA, body: 'Is the red foot chip on or off? Marked feet only says off.', at: NOW - 3 * DAY, editedAt: null, own: false },
    { id: 'c3', author: MAT, body: 'Off. Only the marked ones.', at: NOW - 3 * DAY + 3_600_000, editedAt: null, own: true },
  ],
  total: 3,
  nextCursor: null,
};

const L_BENCH = 'cccccccc-0000-4000-8000-000000000001';
const L_CIRC = 'cccccccc-0000-4000-8000-000000000002';
const L_WARM = 'cccccccc-0000-4000-8000-000000000003';
const L_MINE = 'cccccccc-0000-4000-8000-000000000004';
const summary = (id, kind, name, color, count, sent, over = {}) => ({ id, kind, name, color, public: kind !== 'personal', count, sent, pastCount: 0, updatedAt: NOW - 4 * DAY, ...over });
const WALL_LISTS = {
  canEdit: false,
  gym: [summary(L_BENCH, 'benchmarks', 'Benchmarks', null, 24, 5, { pastCount: 3 }), summary(L_CIRC, 'circuit', 'Blue circuit', 'blue', 12, 7), summary(L_WARM, 'official', 'Warm-ups', null, 8, 8)],
  saved: { count: 6, sent: 2, onPhoto: 6 },
  mine: [summary(L_MINE, 'personal', 'Projects', null, 5, 1)],
};
const listItem = (i, over = {}) => {
  const c = CARDS[i];
  return { id: c.id, name: c.name, grade: c.grade, footRule: c.footRule, sent: c.sent, benchmark: c.benchmark, current: true, hidden: false, addedAt: NOW - i * DAY, ...over };
};
const listPage = (id, over = {}) => ({
  id,
  kind: 'circuit',
  name: 'Blue circuit',
  description: null,
  color: 'blue',
  public: true,
  own: false,
  canEdit: false,
  owner: null,
  wall: { id: WALL40, name: '40° wall', angleDeg: 40 },
  items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => listItem(i)),
  count: 12,
  sent: 5,
  updatedAt: NOW - 4 * DAY,
  ...over,
});

const BOARD = {
  rows: [
    { rank: 1, userId: 'u2', name: 'Lena R', ink: null, sends: 41, hardest: 9, you: false },
    { rank: 2, userId: 'u3', name: 'Sam K', ink: null, sends: 33, hardest: 8, you: false },
    { rank: 3, userId: 'u5', name: 'Priya N', ink: null, sends: 27, hardest: 7, you: false },
    { rank: 4, userId: 'me', name: 'Mat', ink: null, sends: 19, hardest: 8, you: true },
    { rank: 5, userId: 'u4', name: 'Theo Park', ink: null, sends: 14, hardest: 6, you: false },
    { rank: 6, userId: null, name: 'A climber', ink: null, sends: 9, hardest: 5, you: false },
    { rank: 7, userId: 'u7', name: 'Jo Alvarez', ink: null, sends: 6, hardest: null, you: false },
  ],
};

// ---------- gym page data ----------
const row = (climbId, wallId, wallName, grade, holdColor, daysAgo) => ({ climbId, wallId, wallName, grade, kind: 'boulder', holdColor, holdColor2: null, setDate: NOW - daysAgo * DAY });
const GYM_PAGE = (over = {}) => ({
  gym: { slug: 'sst', name: 'Momentum Silver Street' },
  canPost: false,
  following: false,
  home: true,
  news: [
    { kind: 'set', id: 's1', at: NOW - 3 * 3_600_000, wallId: 'sst-w4488', wallName: 'Zone 2', climbs: 6 },
    { kind: 'post', id: 'p1', at: NOW - DAY, body: 'Zone 3 and Zone 4 reset on Tuesday from 9am. Those walls are closed until 4pm.', author: 'Momentum Silver Street', fromGym: true, canDelete: false },
    { kind: 'set', id: 's2', at: NOW - 4 * DAY, wallId: 'sst-w4497', wallName: 'Arch', climbs: 9 },
    { kind: 'post', id: 'p2', at: NOW - 6 * DAY, body: 'New holds on the 40° spray wall. The benchmark list is updated.', author: 'Sam K', fromGym: false, canDelete: false },
  ],
  newThisWeek: [
    row('sst-c2262459', 'sst-w4488', 'Zone 2', 'V1', '#7f0f7e', 0),
    row('sst-c2262470', 'sst-w4488', 'Zone 2', 'V5', '#fc28fc', 0),
    row('sst-c2262464', 'sst-w4488', 'Zone 2', 'V3', '#fffd38', 0),
    row('sst-c2262474', 'sst-w4488', 'Zone 2', 'V6', '#000000', 0),
    row('sst-c2268889', 'sst-w4489', 'Zone 3', 'V5', '#fd9827', 2),
    row('sst-c2268872', 'sst-w4489', 'Zone 3', 'V2', '#376bfb', 2),
  ],
  newThisWeekTotal: 14,
  classics: [
    row('sst-c2253617', 'sst-w4493', 'Zone 7', 'V9', '#389867', 40),
    row('sst-c2255789', 'sst-w4490', 'Zone 4', 'V8', '#000000', 33),
    row('sst-c2261433', 'sst-w4491', 'Zone 5', 'V6', '#376bfb', 21),
    row('sst-c2248916', 'sst-w4494', 'Zone 8', 'V3', '#fffd38', 18),
  ],
  ...over,
});
const EMPTY_PAGE = GYM_PAGE({ news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [] });

// ---------- routes ----------
/** Shell reads every signed-in screen makes, answered quietly. */
async function shell(page, json) {
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: day(NOW) }));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/me/checklist', (r) => json(r, { show: false, done: { notifications: false, follow: false, climb: false, invite: false } }));
  await page.route('**/api/me/profile', (r) => json(r, { level: 1, xp: 0, xpToNext: 100, wallMap: false, styles: { SLAB: 0, CRIMP: 0, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 }, titles: [], banners: [], faNames: [], faRights: [], history: [] }));
}

/**
 * opt: page (gym page body | status number | 'stall'), walls (spray-walls body | status), wallPage (fn id -> body | status),
 * browse (fn(params, photoId) -> items), board (rows | status), lists, problemSent, problemOwn, list (fn id -> body), saved, staff.
 */
function routes(opt = {}) {
  return async (page, { json }) => {
    await shell(page, json);
    const jpeg = await wallJpeg(page);
    const answer = async (r, v, fallback) => {
      if (v === 'stall') {
        await sleep(7000);
        try {
          await json(r, fallback);
        } catch {
          /* the context closed first */
        }
        return;
      }
      if (typeof v === 'number') return json(r, { error: v === 404 ? 'not_found' : 'boom' }, v);
      return json(r, v ?? fallback);
    };
    await page.route('**/api/gyms/*/page', (r) => answer(r, opt.page, GYM_PAGE()));
    await page.route('**/api/gyms/*/follow', (r) => json(r, { following: true }));
    await page.route('**/api/gyms/sst/spray-walls', (r) => answer(r, opt.walls, { canEdit: !!opt.staff, canAdd: !!opt.staff, walls: [{ ...wall40(), problemCount: 128 }, { ...wall25(), problemCount: 42 }] }));
    await page.route('**/api/gyms/sst/spray-leaderboard*', (r) => answer(r, opt.board, BOARD));
    await page.route('**/api/spray/**', async (r) => {
      const req = r.request();
      const url = new URL(req.url());
      const p = url.pathname.replace('/api/spray/', '');
      const m = req.method();
      let mm;
      if ((mm = /^walls\/([^/]+)$/.exec(p))) {
        const id = mm[1];
        const v = opt.wallPage ? opt.wallPage(id) : undefined;
        if (v !== undefined) return answer(r, v);
        const w = id === WALL25 ? wall25() : id === WALL40 ? wall40() : null;
        if (!w) return json(r, { error: 'not_found' }, 404);
        return json(r, { gym: { slug: 'sst', name: 'Momentum Silver Street' }, wall: w, canEdit: !!opt.staff, draftPhoto: null, angleLocked: true, pastCount: id === WALL40 ? 1 : 0, reset: null });
      }
      if ((mm = /^walls\/([^/]+)\/foot-rules$/.exec(p))) return json(r, { canEdit: !!opt.staff, presets: opt.staff ? [{ id: 'fp1', label: 'Kickboard any' }] : [] });
      if ((mm = /^walls\/([^/]+)\/lists$/.exec(p))) return answer(r, opt.lists, mm[1] === WALL40 ? { ...WALL_LISTS, canEdit: !!opt.staff } : { canEdit: false, gym: [], saved: { count: 0, sent: 0, onPhoto: 0 }, mine: [] });
      if ((mm = /^walls\/([^/]+)\/saved$/.exec(p)))
        return answer(r, opt.saved, listPage(null, { kind: 'saved', name: 'Saved', color: null, public: false, own: true, items: [0, 2, 5, 8, 12, 14].map((i) => listItem(i)), count: 6, sent: 2 }));
      if ((mm = /^walls\/([^/]+)\/photos$/.exec(p)))
        return json(r, {
          photos: [
            { id: PHOTO40, version: 2, width: PW, height: PH, publishedAt: NOW - 20 * DAY, replacedAt: null, current: true, problemCount: 128 },
            { id: PAST40, version: 1, width: PW, height: PH, publishedAt: NOW - 210 * DAY, replacedAt: NOW - 20 * DAY, current: false, problemCount: 57 },
          ],
        });
      if ((mm = /^photos\/([^/]+)$/.exec(p))) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg });
      if ((mm = /^photos\/([^/]+)\/holds$/.exec(p))) return json(r, { photoId: mm[1], width: PW, height: PH, version: 3, editable: !!opt.staff, holds: HOLDS.map(({ id, points }) => ({ id, points })) });
      if ((mm = /^photos\/([^/]+)\/hold-use$/.exec(p)))
        return json(r, { photoId: mm[1], problems: 128, holds: HOLDS.slice(0, 60).map((h, i) => [h.id, i % 7 === 0 ? 3 : 0, (i * 7) % 23, i % 5, i % 11 === 0 ? 2 : 0]) });
      if ((mm = /^photos\/([^/]+)\/problems$/.exec(p))) {
        const sp = url.searchParams;
        if (opt.browse === 'error') return json(r, { error: 'boom' }, 500);
        let items = opt.browse ? opt.browse(sp, mm[1]) : CARDS;
        if (sp.get('mine') === '1') items = items.filter((c) => c.own);
        if (sp.get('liked') === '1') items = items.filter((c) => c.liked);
        if (sp.get('sent') === '1') items = items.filter((c) => c.sent);
        if (sp.get('sent') === '0') items = items.filter((c) => !c.sent);
        if (sp.get('saved') === '1') items = items.filter((_, i) => [0, 2, 5].includes(i));
        if (mm[1] === PHOTO25) items = items.slice(0, 4);
        return json(r, { items: items.slice(0, 24), nextCursor: null, total: items.length });
      }
      if ((mm = /^problems\/([^/]+)$/.exec(p)) && m === 'GET') {
        const i = CARDS.findIndex((c) => c.id === mm[1]);
        if (i < 0) return json(r, { error: 'not_found' }, 404);
        if (opt.problem) return answer(r, opt.problem);
        return json(r, problem(i));
      }
      if ((mm = /^problems\/([^/]+)\/social$/.exec(p))) {
        const i = CARDS.findIndex((c) => c.id === mm[1]);
        const so = social(opt.problemSent ?? CARDS[i]?.sent ?? false);
        if (opt.quiet) return json(r, { ...so, you: { ...so.you, liked: false }, sends: 0, likes: 0, comments: 0, crowd: { grade: null, votes: 0, spread: null }, history: [] });
        return json(r, so);
      }
      if ((mm = /^problems\/([^/]+)\/activity$/.exec(p))) return answer(r, opt.activity, ACTIVITY);
      if ((mm = /^problems\/([^/]+)\/comments$/.exec(p))) return answer(r, opt.comments, COMMENTS);
      if ((mm = /^problems\/([^/]+)\/lists$/.exec(p))) return json(r, { saved: false, benchmark: CARDS.find((c) => c.id === mm[1])?.benchmark ?? false, canBenchmark: !!opt.staff, lists: [{ id: L_MINE, kind: 'personal', name: 'Projects', has: false }] });
      if ((mm = /^lists\/([^/]+)$/.exec(p))) {
        const id = mm[1];
        if (opt.list) return answer(r, opt.list(id));
        if (id === L_CIRC) return json(r, listPage(L_CIRC));
        if (id === L_MINE) return json(r, listPage(L_MINE, { kind: 'personal', name: 'Projects', color: null, public: false, own: true, canEdit: true, owner: { id: 'me', name: 'Mat' }, items: [4, 9, 11, 0, 7].map((i) => listItem(i)), count: 5, sent: 1 }));
        if (id === L_BENCH) return json(r, listPage(L_BENCH, { kind: 'benchmarks', name: 'Benchmarks', color: null, items: [1, 3, 5, 6, 8, 10].map((i) => listItem(i, { benchmark: true })), count: 24, sent: 5 }));
        return json(r, { error: 'not_found' }, 404);
      }
      return json(r, { error: 'not_mocked_spray', path: p }, 404);
    });
  };
}

// ---------- measuring what the stills can't show ----------
async function measure(page, name) {
  const vp = page.viewportSize();
  const out = await page.evaluate(() => {
    const vis = (el) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && !el.closest('[aria-hidden="true"]');
    };
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const where = (el) => (el.closest('[role="dialog"]') ? 'dialog' : el.closest('nav[aria-label="Main"], [data-tab-bar], .vekt-shell-tabs') ? 'tabbar' : 'page');
    const small = [];
    const noName = [];
    for (const el of document.querySelectorAll('a[href], button, input, select, textarea, [role="switch"], [role="radio"], [role="tab"], [role="button"]')) {
      if (!vis(el) || where(el) === 'tabbar') continue;
      const r = el.getBoundingClientRect();
      const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline';
      if ((r.width < 44 || r.height < 44) && !inline && el.type !== 'checkbox' && el.type !== 'radio') small.push(`${el.tagName.toLowerCase()} "${label(el)}" ${Math.round(r.width)}x${Math.round(r.height)} (${where(el)})`);
      const named = label(el) || el.getAttribute('aria-labelledby') || (el.id && document.querySelector(`label[for="${el.id}"]`)) || el.closest('label');
      if (!named) noName.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().slice(0, 30)}`);
    }
    const tiny = new Set();
    const indigo = new Set();
    const isIndigo = (c) => /rgb\(124, 31, 255\)|rgb\(111, 0, 255\)|rgb\(179, 139, 255\)|rgb\(195, 168, 255\)/.test(c);
    for (const el of document.querySelectorAll('body *')) {
      if (!vis(el) || where(el) === 'tabbar') continue;
      const s = getComputedStyle(el);
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (text && parseFloat(s.fontSize) < 12) tiny.add(`${parseFloat(s.fontSize)}px "${el.textContent.trim().slice(0, 30)}"`);
      if (isIndigo(s.backgroundColor)) indigo.add(`bg ${el.tagName.toLowerCase()} "${label(el)}"`);
      if (text && isIndigo(s.color)) indigo.add(`text ${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}"`);
      if (isIndigo(s.borderTopColor) && parseFloat(s.borderTopWidth) > 0) indigo.add(`border ${el.tagName.toLowerCase()} "${label(el)}"`);
    }
    const heads = [...document.querySelectorAll('h1, h2, h3')].filter(vis).map((h) => `${h.tagName.toLowerCase()} ${getComputedStyle(h).fontSize}/${getComputedStyle(h).fontWeight} "${h.textContent.trim().slice(0, 30)}"`);
    const glass = document.querySelectorAll('.vekt-glass, .vekt-glass-m').length;
    return { small: small.slice(0, 25), noName: noName.slice(0, 10), tiny: [...tiny].slice(0, 15), indigo: [...indigo].slice(0, 15), heads: heads.slice(0, 12), glass };
  });
  console.log(`[measure ${name}@${vp.width}] ${JSON.stringify(out)}`);
}
const scrollTo = (sel, block = 'start') => async (page) => {
  await page.evaluate(([s, b]) => document.querySelector(s)?.scrollIntoView({ block: b }), [sel, block]);
  await sleep(400);
};
const m = (name, ...steps) => async (page) => {
  for (const s of steps) await s(page);
  await measure(page, name);
};
const click = (sel) => async (page) => {
  await page.locator(sel).first().click();
  await sleep(700);
};
const clickRole = (role, nameText) => async (page) => {
  await page.getByRole(role, { name: nameText, exact: true }).first().click();
  await sleep(700);
};
const scrollDialog = async (page) => {
  const box = await page.locator('[role="dialog"]').last().boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height - 120, box.height / 2));
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 600);
  }
  await sleep(500);
};


/** Scroll a row's own scroller to it, open it, then go Back: logs the scroller's top before and after. */
const scrollerTop = (page, sel) =>
  page.evaluate((q) => {
    const el = document.querySelector(q);
    if (!el) return 'no row';
    let n = el.parentElement;
    while (n && !(n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement;
    const sc = n ?? document.scrollingElement;
    return `${Math.round(sc.scrollTop)} (${sc.tagName.toLowerCase()} ${String(sc.className).slice(0, 40)})`;
  }, sel);
const backRestores = (name, rowSel, waitSel) => async (page) => {
  await page.evaluate((q) => document.querySelector(q)?.scrollIntoView({ block: 'start' }), rowSel);
  await sleep(500);
  const before = await scrollerTop(page, rowSel);
  await page.locator(rowSel).first().click();
  await page.waitForSelector(waitSel, { timeout: 10000 });
  await sleep(800);
  await page.goBack();
  await page.waitForSelector(rowSel, { timeout: 10000 });
  await sleep(1500);
  const after = await scrollerTop(page, rowSel);
  console.log(`[back ${name}@${page.viewportSize().width}] top before=${before} after=${after}`);
};

const W = `/spray/${WALL40}`;
const P0 = `/spray/problem/${pid(0)}`;
const P1 = `/spray/problem/${pid(1)}`;

const ALL = [
  // ---- Gym page
  { name: 'gym-top', url: '/gym/sst', routes: routes(), waitFor: '[data-gym-page-body]', act: m('gym-top') },
  { name: 'gym-spray', url: '/gym/sst', routes: routes(), waitFor: '[data-spray-wall]', act: m('gym-spray', scrollTo('#gym-spray')) },
  { name: 'gym-news', url: '/gym/sst', routes: routes(), waitFor: '[data-news-post]', act: m('gym-news', scrollTo('#gym-news')) },
  { name: 'gym-new', url: '/gym/sst', routes: routes(), waitFor: '[data-new-climb]', act: m('gym-new', scrollTo('#gym-new')) },
  { name: 'gym-classics', url: '/gym/sst', routes: routes(), waitFor: '[data-classic]', act: m('gym-classics', scrollTo('#gym-classics')) },
  { name: 'gym-follow', url: '/gym/sst', routes: routes({ page: GYM_PAGE({ home: false, following: false }) }), waitFor: '[data-gym-page-body]', act: m('gym-follow') },
  { name: 'gym-staff', url: '/gym/sst', routes: routes({ staff: true, page: GYM_PAGE({ canPost: true, news: GYM_PAGE().news.map((n) => (n.kind === 'post' ? { ...n, canDelete: true } : n)) }) }), waitFor: '[data-post-box]', act: m('gym-staff') },
  { name: 'gym-staff-news', url: '/gym/sst', routes: routes({ staff: true, page: GYM_PAGE({ canPost: true, news: GYM_PAGE().news.map((n) => (n.kind === 'post' ? { ...n, canDelete: true } : n)) }) }), waitFor: '[data-post-box]', act: m('gym-staff-news', scrollTo('#gym-spray')) },
  { name: 'gym-report', url: '/gym/sst', routes: routes(), waitFor: '[data-news-post]', act: m('gym-report', scrollTo('#gym-news'), clickRole('button', 'Report')) },
  { name: 'gym-empty', url: '/gym/sst', routes: routes({ page: EMPTY_PAGE, walls: { canEdit: false, canAdd: false, walls: [] } }), waitFor: '[data-gym-page-body]', act: m('gym-empty', scrollTo('#gym-spray')) },
  { name: 'gym-error', url: '/gym/sst', routes: routes({ page: 500 }), act: m('gym-error') },
  { name: 'gym-spray-error', url: '/gym/sst', routes: routes({ walls: 500 }), waitFor: '[data-gym-page-body]', act: m('gym-spray-error', scrollTo('#gym-spray')) },
  { name: 'gym-loading', url: '/gym/sst', routes: routes({ page: 'stall' }), act: m('gym-loading') },
  { name: 'gym-signedout', url: '/gym/sst', signedIn: false, routes: routes(), act: m('gym-signedout') },
  { name: 'gym-missing', url: '/gym/nowhere', routes: routes(), act: m('gym-missing') },

  // ---- The gym's spray pages
  { name: 'spray-liked', url: '/spray/gym/sst/climbs?show=liked', routes: routes(), waitFor: '[data-problem-card]', act: m('spray-liked') },
  { name: 'spray-mine-empty', url: '/spray/gym/sst/climbs?show=mine', routes: routes({ browse: () => CARDS.map((c) => ({ ...c, own: false })) }), waitFor: '[data-gym-wall]', act: m('spray-mine-empty') },
  { name: 'spray-climbs-error', url: '/spray/gym/sst/climbs?show=sent', routes: routes({ browse: 'error' }), waitFor: '[data-gym-wall]', act: m('spray-climbs-error') },
  { name: 'spray-board', url: '/spray/gym/sst/leaderboard', routes: routes(), waitFor: '[data-board-row]', act: m('spray-board') },
  { name: 'spray-board-empty', url: '/spray/gym/sst/leaderboard', routes: routes({ board: { rows: [] } }), act: m('spray-board-empty') },
  { name: 'spray-lists', url: '/spray/gym/sst/lists', routes: routes(), waitFor: '[data-wall-lists]', act: m('spray-lists') },
  { name: 'spray-gym-signedout', url: '/spray/gym/sst/climbs?show=liked', signedIn: false, routes: routes(), act: m('spray-gym-signedout') },

  // ---- One spray wall
  { name: 'wall', url: W, routes: routes(), waitFor: '[data-problem-list]', act: m('wall') },
  { name: 'wall-scrolled', url: W, routes: routes(), waitFor: '[data-problem-list]', act: m('wall-scrolled', scrollTo('[data-problem-list] li:nth-child(6)')) },
  { name: 'wall-menu', url: W, routes: routes(), waitFor: '[data-problem-list]', act: m('wall-menu', click('[data-more]')) },
  { name: 'wall-photo', url: W, routes: routes(), waitFor: '[data-problem-list]', act: m('wall-photo', click('[data-more]'), click('[data-menu-row="photo"]')) },
  { name: 'wall-filter', url: W, routes: routes(), waitFor: '[data-problem-list]', act: m('wall-filter', click('[data-open-filters]')) },
  { name: 'wall-filter-end', url: W, routes: routes(), waitFor: '[data-problem-list]', act: m('wall-filter-end', click('[data-open-filters]'), scrollDialog) },
  { name: 'wall-staff-menu', url: W, routes: routes({ staff: true }), waitFor: '[data-problem-list]', act: m('wall-staff-menu', click('[data-more]')) },
  { name: 'wall-staff-manage', url: W, routes: routes({ staff: true }), waitFor: '[data-problem-list]', act: m('wall-staff-manage', click('[data-more]'), click('[data-menu-row="manage"]')) },
  { name: 'wall-staff-photo', url: W, routes: routes({ staff: true }), waitFor: '[data-problem-list]', act: m('wall-staff-photo', click('[data-more]'), click('[data-menu-row="photo"]'), clickRole('button', 'Show hold use')) },
  {
    name: 'wall-draft',
    url: W,
    routes: routes({ staff: true, wallPage: () => ({ gym: { slug: 'sst', name: 'Momentum Silver Street' }, wall: wall40({ status: 'draft', photo: null }), canEdit: true, draftPhoto: null, angleLocked: false, pastCount: 0, reset: null }) }),
    waitFor: '[data-spray-wall-page]',
    act: m('wall-draft'),
  },
  { name: 'wall-empty', url: W, routes: routes({ browse: () => [] }), waitFor: '[data-problems]', act: m('wall-empty') },
  { name: 'wall-list-error', url: W, routes: routes({ browse: 'error' }), waitFor: '[data-problems]', act: m('wall-list-error') },
  { name: 'wall-missing', url: '/spray/99999999-9999-4999-8999-999999999999', routes: routes(), act: m('wall-missing') },
  { name: 'wall-error', url: W, routes: routes({ wallPage: () => 500 }), act: m('wall-error') },
  { name: 'wall-loading', url: W, routes: routes({ wallPage: () => 'stall' }), act: m('wall-loading') },
  { name: 'wall-signedout', url: W, signedIn: false, routes: routes(), act: m('wall-signedout') },
  { name: 'wall-past', url: `${W}/past`, routes: routes(), act: m('wall-past') },
  { name: 'wall-saved', url: `${W}/saved`, routes: routes(), waitFor: '[data-spray-list]', act: m('wall-saved') },
  { name: 'wall-new', url: `${W}/new`, routes: routes(), act: m('wall-new') },
  { name: 'wall-holds', url: `${W}/holds`, routes: routes({ staff: true }), act: m('wall-holds') },

  // ---- One problem
  { name: 'problem', url: P0, routes: routes(), waitFor: '[data-problem-page]', act: m('problem') },
  { name: 'problem-panel', url: P0, routes: routes(), waitFor: '[data-send-bar]', act: m('problem-panel', scrollTo('[data-send-bar]')) },
  { name: 'problem-activity', url: P0, routes: routes(), waitFor: '[data-set-by]', act: m('problem-activity', scrollTo('[data-set-by]')) },
  { name: 'problem-comments', url: P0, routes: routes(), waitFor: '[data-send-bar]', act: m('problem-comments', scrollTo('[data-set-by]'), clickRole('tab', 'Comments (3)')) },
  { name: 'problem-log', url: P0, routes: routes(), waitFor: '[data-tick]', act: m('problem-log', click('[data-tick]')) },
  { name: 'problem-grade', url: P0, routes: routes(), waitFor: '[data-grade]', act: m('problem-grade', click('[data-grade]')) },
  { name: 'problem-menu', url: P0, routes: routes(), waitFor: '[data-problem-page]', act: m('problem-menu', click('[data-more]')) },
  { name: 'problem-addlist', url: P0, routes: routes(), waitFor: '[data-list-actions]', act: m('problem-addlist', clickRole('button', 'Add to list')) },
  { name: 'problem-vote', url: P1, routes: routes(), waitFor: '[data-grade]', act: m('problem-vote', click('[data-grade]'), click('[data-vote-open]')) },
  { name: 'problem-sent', url: P1, routes: routes(), waitFor: '[data-send-bar]', act: m('problem-sent', scrollTo('[data-send-bar]')) },
  { name: 'problem-from-list', url: W, routes: routes(), waitFor: '[data-problem-card]', act: m('problem-from-list', click('[data-problem-card]'), async (p) => p.waitForSelector('[data-problem-page]')) },
  { name: 'back-wall-list', url: W, routes: routes(), waitFor: '[data-problem-list]', act: m('back-wall-list', backRestores('wall-list', '[data-problem-list] li:nth-child(12) [data-problem-card]', '[data-problem-page]')) },
  { name: 'back-gym-page', url: '/gym/sst', routes: routes(), waitFor: '[data-classic]', act: m('back-gym-page', backRestores('gym-page', 'a[href="/spray/gym/sst/lists"]', '[data-wall-lists]')) },
  { name: 'problem-edit', url: `/spray/problem/${pid(2)}/edit`, routes: routes(), act: m('problem-edit') },
  { name: 'problem-missing', url: '/spray/problem/aaaaaaaa-0000-4000-8000-000000009999', routes: routes(), act: m('problem-missing') },
  { name: 'problem-signedout', url: P0, signedIn: false, routes: routes(), act: m('problem-signedout') },

  // ---- Lists
  { name: 'list-circuit', url: `/spray/list/${L_CIRC}`, routes: routes(), waitFor: '[data-spray-list]', act: m('list-circuit') },
  { name: 'list-mine', url: `/spray/list/${L_MINE}`, routes: routes(), waitFor: '[data-spray-list]', act: m('list-mine') },
  { name: 'list-missing', url: '/spray/list/cccccccc-0000-4000-8000-000000009999', routes: routes(), act: m('list-missing') },
  // ---- More states (second pass)
  { name: 'spray-board-error', url: '/spray/gym/sst/leaderboard', routes: routes({ board: 500 }), act: m('spray-board-error') },
  { name: 'spray-lists-error', url: '/spray/gym/sst/lists', routes: routes({ lists: 500 }), act: m('spray-lists-error') },
  { name: 'problem-error', url: P0, routes: routes({ problem: 500 }), act: m('problem-error') },
  { name: 'problem-loading', url: P0, routes: routes({ problem: 'stall' }), act: m('problem-loading') },
  {
    name: 'problem-quiet',
    url: `/spray/problem/${pid(9)}`,
    routes: routes({ quiet: true, activity: { items: [], nextCursor: null }, comments: { items: [], total: 0, nextCursor: null } }),
    waitFor: '[data-send-bar]',
    act: m('problem-quiet', scrollTo('[data-set-by]')),
  },
  {
    name: 'problem-quiet-comments',
    url: `/spray/problem/${pid(9)}`,
    routes: routes({ quiet: true, activity: { items: [], nextCursor: null }, comments: { items: [], total: 0, nextCursor: null } }),
    waitFor: '[data-send-bar]',
    act: m('problem-quiet-comments', scrollTo('[data-set-by]'), click('[role="tablist"] [role="tab"]:nth-child(2)')),
  },
  { name: 'list-error', url: `/spray/list/${L_CIRC}`, routes: routes({ list: () => 500 }), act: m('list-error') },
  { name: 'saved-empty', url: `${W}/saved`, routes: routes({ saved: listPage(null, { kind: 'saved', name: 'Saved', color: null, public: false, own: true, items: [], count: 0, sent: 0 }) }), act: m('saved-empty') },
];

// AUDIT_PHONE=1 takes phone stills only (a fast pass while the mocks are being fixed).
// AUDIT_ONLY=name,name takes only those shots (a second pass over new or fixed shots).
const ONLY = process.env.AUDIT_ONLY ? new Set(process.env.AUDIT_ONLY.split(',')) : null;
const PICKED = ONLY ? ALL.filter((s) => ONLY.has(s.name)) : ALL;
export const shots = process.env.AUDIT_PHONE ? PICKED.map((s) => ({ ...s, viewports: ['phone'] })) : PICKED;
