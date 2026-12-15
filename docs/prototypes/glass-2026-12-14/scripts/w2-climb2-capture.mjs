// Stills of the climb sheet's wave-2 pages (claude/glass-w2-climb2) for docs/prototypes/glass-2026-12-14/w2-climb2: Your
// take (stars and grade opinion), Report and Block as one form each, Add to a list, and the comment steps, all inside the
// sheet, plus the switch-off climb page. The real app at /climb/<id> with the map-first switch on (localStorage
// vekt.mapfirst=1), 390x844 at DPR 2, GPU raster, a signed-in climber on the e2e Silver Street fixture. The API is mocked
// by route interception and keeps what the worker would keep (sends, ratings, comments, lists, reports, blocks), so the
// refetches after a tap agree. Adapted from climb-capture.mjs (wave 1) and all-capture.mjs (the integrator's).
//   node w2-climb2-capture.mjs [names...]      needs a vite server on PORT (5402); raw PNGs to $RAW
import { createRequire } from 'node:module';
import fs from 'node:fs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-climb2';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5402';
const BASE = `http://localhost:${PORT}`;
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/w2-climb2`;
const RAW = process.env.RAW ?? '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/w2-climb2/raw';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(RAW, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);

// ----- data -----
const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const SST = JSON.parse(SST_TEXT);
const SHOWN = { 'Zone 13': 'Comp Wall 13', 'Zone 6': 'Hummingbird 6', Starboard: 'Pearl Starboard' };
const COMP = 'sst-c2234288'; // Blue V1, Comp Wall 13
const HUMMINGBIRD = 'sst-c2253625'; // Green V7, Hummingbird 6
const PEARL = 'sst-c2238395'; // Black V6, Pearl Starboard
const NOW = Date.now();
const H = 3_600_000;
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const person = (userId, name) => ({ userId, name, ink: null, grade: null, followable: true, following: false });
const startComments = () => [
  { id: 'k1', author: person('u2', 'Ana'), body: 'Left hand on the sloper first, then the rest goes.', at: NOW - 3 * H, own: false },
  { id: 'k2', author: person('u3', 'Jo'), body: 'The top is the hard bit.', at: NOW - 26 * H, own: false },
  { id: 'k3', author: person('u1', 'Mathew'), body: 'Heel hook at the start helps.', at: NOW - 48 * H, own: true },
  { id: 'k4', author: person('u4', 'Sam'), body: 'Fun one.', at: NOW - 96 * H, own: false },
];
// The feed (all-capture's and social-capture's): Lena's session, opened from its card, with her More menu.
const fperson = (userId, name, grade, following = true) => ({ userId, name, ink: null, grade, followable: true, following });
const tally = (respect) => ({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: respect }, mine: [] });
const dayIn = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const lena = fperson('lena', 'Lena Ortiz', 'V6');
const LENA_AT = NOW - 1.5 * H;
const LENA_ID = `lena:sst:${dayIn(LENA_AT)}`;
const FEED = {
  cards: [{ id: LENA_ID, type: 'session', at: LENA_AT, person: lena, gym: 'sst', day: dayIn(LENA_AT), start: LENA_AT - 2 * H, end: LENA_AT, private: false, own: false, piecesTaken: [], pieceNames: [], sends: 3, hardest: 'V6', flashes: 1, grades: [], moreGrades: 0, faNames: [], reactions: tally(4), comments: 0 }],
  nextBefore: null, caughtUp: true, suggestions: null,
};
const DETAIL = {
  id: LENA_ID, person: lena, own: false, private: false, gym: 'sst', day: dayIn(LENA_AT), startAt: LENA_AT - 2 * H, minutes: 112, sends: 3, flashes: 1, hardest: 'V6', piecesTaken: [], pieceNames: [],
  climbs: [COMP, HUMMINGBIRD, PEARL].map((id, i) => {
    const c = SST.climbs.find((x) => x.id === id);
    return { ascentId: `a${i}`, climbId: id, clipId: null, at: LENA_AT - H + i * 600_000, grade: c.grade, hold: 'x', holdHex: c.holdColor, wall: 'Comp Wall 13', flash: i === 1, scored: true, reason: null };
  }),
  reactions: tally(4),
  comments: [],
};

/** n other climbers' ratings: stars around 4.2, grade votes leaning harder. */
const others = (n) => Array.from({ length: n }, (_, i) => ({ stars: [4, 5, 4, 3, 5][i % 5], gradeVote: [1, 0, 1, -1, 0, 1][i % 6] }));

const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

/**
 * A fresh signed-in page with the API mocked. `st` holds what the worker would keep: `sent` / `flashed` climb ids,
 * `ratings[id] = { mine, others }`, `comments`, `lists`, `reports`, `blocks`, and every rating PUT in `puts`.
 */
async function open(url, st = {}, { mapFirst = true, signedIn = true } = {}) {
  const s = { sent: [], flashed: [], tries: {}, ratings: {}, comments: startComments(), lists: [], reports: [], blocks: [], puts: [], posts: [], ...st };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const missed = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript((on) => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    if (on) localStorage.setItem('vekt.mapfirst', '1');
    else localStorage.removeItem('vekt.mapfirst');
  }, mapFirst);
  const ratingOf = (id) => {
    const r = s.ratings[id] ?? { mine: null, others: [] };
    const canRate = s.sent.includes(id);
    if (!canRate) return { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null };
    const mine = r.mine && (r.mine.stars !== null || r.mine.gradeVote !== null) ? r.mine : null;
    const oStars = r.others.filter((o) => o.stars !== null);
    const oVotes = r.others.filter((o) => o.gradeVote !== null);
    const need = (n) => Math.max(0, 3 - n);
    const n = (v) => oVotes.filter((o) => o.gradeVote === v).length + (mine?.gradeVote === v ? 1 : 0);
    return {
      canRate,
      canVoteGrade: true,
      mine,
      stars: mine?.stars ? { othersNeeded: need(oStars.length), average: need(oStars.length) === 0 ? Math.round(((oStars.reduce((a, o) => a + o.stars, 0) + mine.stars) / (oStars.length + 1)) * 10) / 10 : null } : null,
      grade: mine?.gradeVote !== null && mine?.gradeVote !== undefined ? (need(oVotes.length) > 0 ? { softer: null, asSet: null, harder: null, othersNeeded: need(oVotes.length) } : { othersNeeded: 0, softer: n(-1), asSet: n(0), harder: n(1) }) : null,
    };
  };
  const crowdOf = (id) => {
    const r = s.ratings[id] ?? { mine: null, others: [] };
    const all = [...r.others.filter((o) => o.stars !== null).map((o) => o.stars), ...(r.mine?.stars ? [r.mine.stars] : [])];
    return all.length >= 3 ? { average: Math.round((all.reduce((a, x) => a + x, 0) / all.length) * 10) / 10, count: all.length } : null;
  };
  const climbPage = (id) => {
    const c = SST.climbs.find((x) => x.id === id);
    const w = SST.walls.find((x) => x.id === c.wallId);
    const youSent = s.sent.includes(id);
    const p = {
      // The fixture keeps the gym payload's hidden "V?"; the climb page reads "V?" only with a null number (K3).
      id, gymSlug: 'sst', wallId: c.wallId, wallName: SHOWN[w.name] ?? w.name, grade: c.gradeNumeric === null ? c.grade : `V${c.gradeNumeric}`, gradeNumeric: c.gradeNumeric, kind: 'boulder', holdColor: c.holdColor, holdColor2: c.holdColor2,
      setDate: w.setStartedAt, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 12,
      recentSenders: youSent ? [{ id: 'u1', name: 'Mathew', at: NOW - 2 * 864e5, flash: s.flashed.includes(id) }] : [], youSent, youProject: false, live: true,
      rating: signedIn ? ratingOf(id) : null, crowdStars: crowdOf(id),
    };
    // `over(id, page)`: a page the worker's other states would give (a taken-down climb, a send it has not counted yet).
    return s.over ? s.over(id, p) : p;
  };
  await page.route('**/api/**', (r) => (missed.push(new URL(r.request().url()).pathname), json(r, { error: 'not mocked' }, 404)));
  // `gameOff`: the game-off gym, whose map shows the climb marks to flick (as map-zones.spec serves it).
  await page.route('**/api/gyms/sst', (r) => json(r, s.gameOff ? { ...SST, gym: { ...SST.gym, game: false } } : SST_TEXT));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: NOW }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date(NOW - 7 * 864e5).toISOString(), climbs: { [COMP]: 6, [HUMMINGBIRD]: 3, [PEARL]: 2 } }));
  await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
  await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/projects', (r) => json(r, { open: [], sent: [], tries: 0 }));
  await page.route('**/api/me/lists', (r) => json(r, { lists: s.lists }));
  await page.route('**/api/me/lists?*', (r) => json(r, { lists: s.lists }));
  await page.route('**/api/lists/*/climbs/*', (r) => {
    const id = new URL(r.request().url()).pathname.split('/').at(-3);
    const l = s.lists.find((x) => x.id === id);
    if (l) {
      l.has = r.request().method() === 'PUT';
      l.count += l.has ? 1 : -1;
    }
    return json(r, { ok: true });
  });
  await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 0 }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: s.sent, flashedIds: s.flashed }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: Object.fromEntries(Object.entries(s.tries).map(([id, n]) => [id, { tries: n, project: false }])) }));
  await page.route('**/api/blocks', (r) => (r.request().method() === 'POST' ? (s.blocks.push(r.request().postDataJSON()), json(r, { ok: true })) : json(r, { blocked: [] })));
  await page.route('**/api/reports', (r) => (s.reports.push(r.request().postDataJSON()), json(r, { ok: true })));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: '2026-12-15' }));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/auth/get-session', (r) => (signedIn ? json(r, { session: { id: 's' }, user: { id: 'u1', email: 'climber@example.com', name: 'Mathew' } }) : json(r, null)));
  await page.route('**/api/auth/providers', (r) => json(r, { google: true, magicLink: false, preview: false, apple: false, emailOtp: true, devSignIn: false }));
  await page.route('**/api/setter/me', (r) => json(r, { error: 'unauthorized' }, 401));
  await page.route('**/api/push/key', (r) => json(r, { publicKey: null }));
  await page.route('**/api/climbs/*', (r) => json(r, climbPage(new URL(r.request().url()).pathname.split('/').pop())));
  await page.route('**/api/climbs/*/rating', async (r) => {
    const id = new URL(r.request().url()).pathname.split('/').at(-2);
    const body = r.request().postDataJSON();
    s.puts.push({ id, ...body });
    await sleep(350); // a phone's round trip, so the optimistic fill shows before the answer
    if (!s.sent.includes(id)) return json(r, { error: 'no_send' }, 403);
    const cur = s.ratings[id] ?? (s.ratings[id] = { mine: null, others: [] });
    const mine = { stars: cur.mine?.stars ?? null, gradeVote: cur.mine?.gradeVote ?? null };
    if (body.stars !== undefined) mine.stars = body.stars;
    if (body.gradeVote !== undefined) mine.gradeVote = body.gradeVote;
    cur.mine = mine.stars === null && mine.gradeVote === null ? null : mine;
    return json(r, ratingOf(id));
  });
  await page.route('**/api/climbs/*/comments', (r) => {
    if (r.request().method() === 'POST') {
      const c = { id: `k${s.comments.length + 10}`, author: person('u1', 'Mathew'), body: r.request().postDataJSON().body, at: Date.now(), own: true };
      s.comments.unshift(c);
      return json(r, c);
    }
    return json(r, { items: s.comments, total: s.comments.length, nextCursor: null });
  });
  await page.route('**/api/climb-comments/*', (r) => {
    const id = new URL(r.request().url()).pathname.split('/').pop();
    s.comments = s.comments.filter((c) => c.id !== id);
    return json(r, { ok: true });
  });
  await page.route('**/api/climbs/*/tries', (r) => {
    const id = new URL(r.request().url()).pathname.split('/').at(-2);
    s.tries[id] = Math.max(0, (s.tries[id] ?? 0) + (r.request().postDataJSON()?.delta ?? 0));
    return json(r, { tries: s.tries[id] });
  });
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON();
    s.posts.push(req);
    for (const x of req.sends) {
      if (!s.sent.includes(x.climbId)) s.sent.push(x.climbId);
      if (x.isFlash && !s.flashed.includes(x.climbId)) s.flashed.push(x.climbId);
    }
    return json(r, { accepted: req.sends.map((x) => ({ clientId: x.clientId, ascentId: `a-${x.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 10 })), rejected: [], tier: { tier: 'BASE', provisional: true } });
  });
  await page.route('**/api/feed?*', (r) => json(r, FEED));
  await page.route('**/api/sessions/**', (r) => json(r, DETAIL));
  await page.route('**/api/me/following', (r) => json(r, { people: [{ userId: 'lena', name: 'Lena Ortiz' }] }));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.goto(`${BASE}${url}`);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, s, missed };
}

const SHEET = '[data-sheet="climb"]';
async function climbSheet(id, st, opts) {
  const o = await open(`/climb/${id}`, st, opts);
  await o.page.waitForSelector(`${SHEET} [data-climb-sheet]`, { timeout: 20000 });
  await sleep(2200);
  return o;
}
const pageTitle = (page) => page.locator(`${SHEET} [data-sheet-title]`).textContent();
async function shot(page, name) {
  const file = `${RAW}/${name}.png`;
  await page.screenshot({ path: file });
  return file;
}

/** One labelled image: panels side by side (mock-up left where there is one), a caption under them. JPEG under 400 KB. */
async function compose(name, panels, rawCaption) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const caption = esc(rawCaption);
  const imgs = panels.map((p) => ({ ...p, label: esc(p.label), src: `data:image/png;base64,${fs.readFileSync(p.file).toString('base64')}` }));
  const ctx = await b.newContext({ viewport: { width: 390 * imgs.length + 24 * (imgs.length + 1), height: 844 + 110 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#0b0b0d;color:#e9e8ee;font:600 14px -apple-system,Helvetica,sans-serif">
    <div style="display:flex;gap:24px;padding:16px 24px 0">${imgs
      .map((p) => `<figure style="margin:0;width:390px"><figcaption style="height:28px">${p.label}</figcaption><img src="${p.src}" style="width:390px;height:844px;display:block;border-radius:6px"></figure>`)
      .join('')}</div>
    <p style="margin:10px 24px 0;padding-bottom:14px;font-weight:400;color:#a4a3ab;max-width:${390 * imgs.length + 24 * (imgs.length - 1)}px">${caption}</p></body></html>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  let q = 82;
  for (;;) {
    await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: q, fullPage: true });
    if (fs.statSync(`${OUT}/${name}.jpg`).size < 400 * 1024 || q <= 40) break;
    q -= 8;
  }
  await ctx.close();
  const kb = Math.round(fs.statSync(`${OUT}/${name}.jpg`).size / 1024);
  check(`${name}.jpg under 400 KB`, kb < 400, `${kb} KB, q ${q}`);
}

const shots = {
  /** 01: log a send from the sheet; once it is saved, the quiet row under Your attempts. Then the page, then a rating. */
  async take() {
    const o = await climbSheet(COMP, { ratings: { [COMP]: { mine: null, others: others(17) } } });
    const { page, s } = o;
    check('take: no row before the climb is logged', (await page.locator(`${SHEET} [data-row="take"]`).count()) === 0);
    await page.click(`${SHEET} [data-control="log"]`);
    await page.waitForSelector(`${SHEET} [data-row="take"]`, { timeout: 3000 });
    check('take: the row shows at once after Log a send (send still held)', true, await page.locator(`${SHEET} [data-row="take"]`).textContent());
    await page.waitForFunction(() => document.querySelector('[data-sheet="climb"] [data-log-state]')?.getAttribute('data-log-state') === 'sent', null, { timeout: 4000 });
    await sleep(7000); // past the 6 s Undo: posted and saved
    check('take: the send reached /api/log', s.posts.length === 1, s.posts.length);
    const a = await shot(page, 'take-row');
    await page.click(`${SHEET} [data-row="take"]`);
    await page.waitForSelector(`${SHEET} [data-take="open"]`, { timeout: 6000 });
    await sleep(900);
    check('take: page title Your take', (await pageTitle(page)) === 'Your take', await pageTitle(page));
    const avg = await page.locator(`${SHEET} [data-take-average]`).textContent();
    check('take: the average from 17 others (Average 4.2 from 17 ratings)', /Average \d\.\d from 17 ratings/.test(avg), avg);
    const c = await shot(page, 'take-page');
    // Four stars, then Harder: each shows at once (optimistic), then the server's answer replaces it.
    await page.click(`${SHEET} [data-star="4"]`);
    await sleep(120);
    const pressedEarly = await page.locator(`${SHEET} [data-star="4"]`).getAttribute('aria-pressed');
    check('take: 4 stars show before the server answers', pressedEarly === 'true', pressedEarly);
    await sleep(900);
    await page.click(`${SHEET} [data-grade-vote="1"]`);
    await sleep(1400);
    const after = await page.evaluate(() => {
      const sh = document.querySelector('[data-sheet="climb"]');
      return {
        stars: sh.querySelector('[data-take-stars]')?.getAttribute('data-take-stars'),
        harder: sh.querySelector('[data-grade-vote="1"]')?.getAttribute('aria-pressed'),
        rows: [...sh.querySelectorAll('[data-grade-vote]')].map((r) => r.textContent).join(' | '),
        avg: sh.querySelector('[data-take-average]')?.textContent,
      };
    });
    check('take: saved 4 stars and Harder', s.ratings[COMP].mine?.stars === 4 && s.ratings[COMP].mine?.gradeVote === 1, JSON.stringify(s.ratings[COMP].mine));
    check('take: the page shows them, the average now counts yours (18)', after.stars === '4' && after.harder === 'true' && /from 18 ratings/.test(after.avg), JSON.stringify(after));
    const d = await shot(page, 'take-saved');
    await page.click(`${SHEET} [data-control="back"]`);
    await sleep(1100);
    const row = await page.locator(`${SHEET} [data-row="take"]`).textContent();
    check('take: back on the sheet, the row reads Your take with what you gave', /Your take/.test(row) && /4 stars · Harder/.test(row), row);
    const stat = await page.locator(`${SHEET} [data-climb-stat="rating"]`).textContent();
    check('take: the Rating stat counts the new rating', /\(18\)/.test(stat), stat);
    const e = await shot(page, 'take-back');
    await compose('01-take-from-the-sheet', [
      { label: 'After Log a send: Rate this climb', file: a },
      { label: 'Your take', file: c },
      { label: '4 stars and Harder, saved', file: d },
      { label: 'Back: the row says what you gave', file: e },
    ], 'Blue V1, Comp Wall 13. Once the climb is logged, a quiet row under Your attempts opens Your take (the optional layer after a log). Each tap saves on its own and shows at once; the climbers\' average counts the new rating (17 others + yours = 18). The grade rows show the votes once 3 other climbers have voted.');
    await o.ctx.close();
  },

  /** 02: the Rating stat with 18 ratings opens the page; with 2 the stat is left out and the page says when it shows. */
  async counts() {
    const o18 = await climbSheet(HUMMINGBIRD, { sent: [HUMMINGBIRD], ratings: { [HUMMINGBIRD]: { mine: null, others: others(18) } } });
    const a = await shot(o18.page, 'r18-sheet');
    await o18.page.click(`${SHEET} button[data-climb-stat="rating"]`);
    await o18.page.waitForSelector(`${SHEET} [data-take="open"]`, { timeout: 6000 });
    await sleep(900);
    const c = await shot(o18.page, 'r18-take');
    check('counts: 18 ratings, the stat opens Your take', (await pageTitle(o18.page)) === 'Your take');
    await o18.ctx.close();
    const o2 = await climbSheet(HUMMINGBIRD, { sent: [HUMMINGBIRD], ratings: { [HUMMINGBIRD]: { mine: null, others: others(2) } } });
    check('counts: 2 ratings, no Rating stat', (await o2.page.locator(`${SHEET} [data-climb-stat="rating"]`).count()) === 0);
    const d = await shot(o2.page, 'r2-sheet');
    await o2.page.click(`${SHEET} [data-row="take"]`);
    await o2.page.waitForSelector(`${SHEET} [data-take="open"]`, { timeout: 6000 });
    await o2.page.click(`${SHEET} [data-star="5"]`);
    await sleep(1500);
    const avg = await o2.page.locator(`${SHEET} [data-take-average]`).textContent();
    check('counts: 2 others + yours = 3: the average shows (owner rule counts you)', /from 3 ratings/.test(avg), avg);
    await o2.ctx.close();
    const o1 = await climbSheet(HUMMINGBIRD, { sent: [HUMMINGBIRD], ratings: { [HUMMINGBIRD]: { mine: null, others: others(1) } } });
    await o1.page.click(`${SHEET} [data-row="take"]`);
    await o1.page.waitForSelector(`${SHEET} [data-take="open"]`, { timeout: 6000 });
    await o1.page.click(`${SHEET} [data-star="5"]`);
    await sleep(1500);
    const avg1 = await o1.page.locator(`${SHEET} [data-take-average]`).textContent();
    check('counts: 1 other + yours = 2: no average, the line says when it shows', /shows once 3 climbers/.test(avg1), avg1);
    const e = await shot(o1.page, 'r2-take');
    await o1.ctx.close();
    await compose('02-ratings-2-and-18', [
      { label: '18 ratings: the Rating stat', file: a },
      { label: 'A tap on it: Your take', file: c },
      { label: '2 ratings: no Rating stat', file: d },
      { label: '2 with yours: no average yet', file: e },
    ], 'Green V7, Hummingbird 6, sent. The climbers\' average shows from 3 ratings (owner rule, yours included), on the sheet and on the page; below that neither shows a number or a count. The worker\'s rule on who may rate is unchanged: a live send.');
  },

  /** 03: /climb/<id>#rate (the map's "Add details") opens the sheet on Your take at full height; Back goes to half. */
  async hash() {
    const o = await open(`/climb/${PEARL}#rate`, { sent: [PEARL], ratings: { [PEARL]: { mine: { stars: 3, gradeVote: 0 }, others: others(9) } } });
    await o.page.waitForSelector(`${SHEET} [data-take="open"]`, { timeout: 20000 });
    await sleep(2200);
    check('hash: opens on Your take', (await pageTitle(o.page)) === 'Your take');
    const a = await shot(o.page, 'hash-take');
    await o.page.click(`${SHEET} [data-control="back"]`);
    await sleep(1400);
    check('hash: Back shows the climb, the address keeps #rate and the page does not come back', (await o.page.locator(`${SHEET} [data-climb-sheet]`).count()) === 1 && (await o.page.evaluate(() => location.hash)) === '#rate');
    const c = await shot(o.page, 'hash-back');
    await o.ctx.close();
    await compose('03-open-from-rate', [
      { label: '/climb/<id>#rate', file: a },
      { label: 'Back', file: c },
    ], 'Black V6, Pearl Starboard, rated before (3 stars, As set). The map\'s "Add details" after a flick goes to /climb/<id>#rate: the sheet opens on Your take at full height, and Back goes to the climb at half height.');
  },

  /** 04: who may rate: not sent yet, signed out. */
  async gates() {
    const o = await climbSheet(COMP, { ratings: { [COMP]: { mine: null, others: others(18) } } });
    await o.page.click(`${SHEET} button[data-climb-stat="rating"]`);
    await o.page.waitForSelector(`${SHEET} [data-take="notSent"]`, { timeout: 6000 });
    await sleep(900);
    const a = await shot(o.page, 'gate-notsent');
    await o.ctx.close();
    const o2 = await climbSheet(COMP, { ratings: { [COMP]: { mine: null, others: others(18) } } }, { signedIn: false });
    await o2.page.click(`${SHEET} button[data-climb-stat="rating"]`);
    await o2.page.waitForSelector(`${SHEET} [data-take="signedOut"]`, { timeout: 6000 });
    await sleep(900);
    const c = await shot(o2.page, 'gate-signedout');
    await o2.ctx.close();
    await compose('04-take-before-a-send', [
      { label: 'Not sent yet', file: a },
      { label: 'Signed out', file: c },
    ], 'Blue V1, Comp Wall 13, 18 ratings. Before a send the page shows the climbers\' rating and says what it takes to rate; signed out it offers Sign in. No stars to tap that the server would refuse.');
  },

  /** 06: Report a problem from the climb sheet's More: the shared report form, then its thanks. */
  async report() {
    const o = await climbSheet(COMP, { sent: [COMP] });
    const { page, s } = o;
    await page.click(`${SHEET} [data-control="more"]`);
    await page.getByRole('menuitem', { name: 'Report a problem' }).click();
    await page.waitForSelector(`${SHEET} [data-report-form="climb"]`);
    await sleep(900);
    await page.click(`${SHEET} [data-reason="loose_hold"]`);
    await page.locator(`${SHEET} textarea`).fill('The blue crimp near the top spins.');
    await sleep(500);
    const a = await shot(page, 'report-form');
    const radio = await page.locator(`${SHEET} [data-reason="loose_hold"]`).evaluate((e) => `${e.getAttribute('role')} ${e.getAttribute('aria-checked')}`);
    check('report: the picked reason is a checked radio', radio === 'radio true', radio);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForSelector(`${SHEET} [data-report-sent]`);
    await sleep(800);
    check('report: one report with the reason and the note reached /api/reports', s.reports.length === 1 && s.reports[0].reason === 'loose_hold' && /spins/.test(s.reports[0].note ?? ''), JSON.stringify(s.reports));
    const c = await shot(page, 'report-sent');
    await o.ctx.close();
    await compose('06-report-a-problem', [
      { label: 'More, Report a problem', file: a },
      { label: 'Sent', file: c },
    ], 'Blue V1, Comp Wall 13. The report form is one form app-wide now (climbsheet/forms.tsx): the climb sheet, the feed\'s and projects\' safety page, and with the switch on every place the old report sheet drew.');
  },

  /** 07: the feed's safety page (feed/glass/SafetyPage) with the shared forms: report Lena, then Block after the thanks. */
  async feed() {
    const o = await open('/feed', {});
    const { page, s } = o;
    await page.waitForSelector('[data-feed-post="session"] > button', { timeout: 20000 });
    await sleep(1200);
    await page.locator('[data-feed-post="session"] > button').first().click();
    await page.waitForSelector('[data-glass-session]');
    await sleep(900);
    await page.locator('[data-sheet="feed"] [data-control="more"]').click();
    await page.getByRole('menuitem', { name: 'Report Lena Ortiz' }).click();
    await page.waitForSelector('[data-safety-page="report"] [data-report-form="player"]');
    await sleep(900);
    const old = await page.locator('[data-person-sheet], .underline').count();
    check('feed: no old safety body (no person sheet, no underlined buttons)', old === 0, old);
    await page.click('[data-reason="harassment"]');
    await sleep(400);
    const a = await shot(page, 'feed-report');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForSelector('[data-safety-page="report"] [data-report-sent]');
    await sleep(800);
    const c = await shot(page, 'feed-sent');
    await page.click('[data-control="report-block"]');
    await page.waitForSelector('[data-safety-page="block"] [data-block-step]');
    await sleep(900);
    const d = await shot(page, 'feed-block');
    await page.click('[data-control="block"]');
    await sleep(1200);
    check('feed: report and block reached the API', s.reports.length === 1 && s.reports[0].targetType === 'player' && s.blocks.length === 1, `${JSON.stringify(s.reports)} ${JSON.stringify(s.blocks)}`);
    await o.ctx.close();
    await compose('07-feed-report-and-block', [
      { label: 'Feed, Lena\'s session, Report', file: a },
      { label: 'Sent: Block or Done', file: c },
      { label: 'Block', file: d },
    ], 'The feed\'s safety page now draws the climb sheet\'s forms in place of the old report sheet and block step: the reasons as a pick list, Send, the thanks line, Block in red.');
  },

  /** 08: the old bodies' hosts with the switch on: spray's glass sheet with ReportSheet, the old sheet with BlockStep. */
  async hosts() {
    const o = await open('/lab/preview/climb2?s=spray', {});
    await o.page.waitForSelector('[data-spray-sheet] [data-report-form="spray_problem"]', { timeout: 20000 });
    await sleep(1600);
    await o.page.click('[data-reason="spam"]');
    await sleep(400);
    const a = await shot(o.page, 'host-spray');
    const gap = await o.page.evaluate(() => {
      const row = document.querySelector('[data-reason="spam"]').getBoundingClientRect();
      const title = document.querySelector('[data-spray-sheet] h2').getBoundingClientRect();
      return { left: Math.round(row.left), below: Math.round(document.querySelector('[data-row="reason-spam"]').closest('div.mx-4').getBoundingClientRect().top - title.bottom) };
    });
    check('hosts: spray sheet rows 16 px from the edge, as on the climb sheet', gap.left === 16, JSON.stringify(gap));
    await o.ctx.close();
    const o2 = await open('/lab/preview/climb2?s=old', {});
    await o2.page.waitForSelector('[data-person-sheet] [data-block-step]', { timeout: 20000 });
    await sleep(1200);
    const c = await shot(o2.page, 'host-old');
    await o2.ctx.close();
    await compose('08-old-hosts-switch-on', [
      { label: 'Spray\'s glass sheet: ReportSheet', file: a },
      { label: 'An old sheet: BlockStep', file: c },
    ], 'With the map-first switch on, safety/ReportSheet and BlockStep draw the glass forms wherever they are still used (here the spray screens\' glass sheet, and the old sheet that screens not yet in glass open). Switch off, the old bodies are unchanged: their markup was compared byte for byte before and after.');
  },

  /** 09: Add to a list from More: the glass list rows (lists/AddToList's), a tap, and a new list. */
  async lists() {
    const lists = [
      { id: 'a', name: 'Warm ups', public: false, count: 3, updatedAt: NOW, has: true },
      { id: 'b', name: 'Crimps to try', public: false, count: 5, updatedAt: NOW, has: false },
    ];
    const o = await climbSheet(COMP, { sent: [COMP], lists });
    const { page } = o;
    await page.route('**/api/lists', (r) => {
      const l = { id: 'c', name: r.request().postDataJSON().name, public: false, count: 0, updatedAt: Date.now(), has: false };
      lists.push(l);
      return json(r, { id: l.id });
    });
    await page.click(`${SHEET} [data-control="more"]`);
    await page.getByRole('menuitem', { name: 'Add to a list' }).click();
    await page.waitForSelector(`${SHEET} [data-add-to-list-rows] [data-list-choice]`);
    await sleep(900);
    const a = await shot(page, 'lists-open');
    await page.click(`${SHEET} [data-list-choice="b"]`);
    await page.locator(`${SHEET} input[maxlength="40"]`).fill('Tuesday');
    await page.click(`${SHEET} [data-control="list-create"]`);
    await sleep(1500);
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-sheet="climb"] [data-list-choice]')].map((r) => `${r.textContent}:${r.getAttribute('aria-checked')}`).join(' | '));
    check('lists: Crimps to try added, Tuesday made with the climb in', /Crimps to try:true/.test(rows) && /Tuesday:true/.test(rows), rows);
    const c = await shot(page, 'lists-after');
    await o.ctx.close();
    await compose('09-add-to-a-list', [
      { label: 'More, Add to a list', file: a },
      { label: 'A tap, and a new list', file: c },
    ], 'The climb sheet\'s Add to a list page draws lists/AddToList\'s rows (its own copy is gone): inside a glass sheet they are the kit\'s pick rows, with the checkbox semantics and data-list-choice kept, and a glass Create and add. Outside one (switch off) the old rows, unchanged.');
  },

  /** 10: comments inside the sheet: post, delete your own, report one, block its climber. Grey avatars. */
  async comments() {
    const o = await climbSheet(COMP, { sent: [COMP] });
    const { page, s } = o;
    await page.click(`${SHEET} [data-row="comments"]`);
    await page.waitForSelector(`${SHEET} [data-climb-comment]`);
    await sleep(900);
    await page.locator(`${SHEET} [data-climb-comment-composer] textarea`).fill('Matched the sloper and it went.');
    await page.click(`${SHEET} [data-control="post"]`);
    await page.waitForFunction(() => document.querySelector('[data-sheet="climb"] [data-climb-comment]')?.textContent?.includes('Matched the sloper'), null, { timeout: 5000 });
    await sleep(700);
    const purple = await page.evaluate(() => [...document.querySelectorAll('[data-sheet="climb"] [data-climb-comment] > span')].map((e) => getComputedStyle(e).backgroundColor));
    check('comments: every avatar grey (no purple for yours)', purple.every((c) => c === 'rgb(60, 60, 67)'), [...new Set(purple)].join(' '));
    check('comments: the page is at full height (every comment\'s menu reachable)', (await page.locator(SHEET).getAttribute('data-detent')) === 'full');
    const a = await shot(page, 'comments-posted');
    // Delete your own (k3).
    await page.click(`${SHEET} [data-comment-menu="k3"]`);
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.waitForSelector(`${SHEET} [data-comment-confirm]`);
    await sleep(800);
    const c = await shot(page, 'comments-delete');
    await page.click(`${SHEET} [data-control="delete"]`);
    await page.waitForSelector(`${SHEET} [data-climb-comments]`);
    await sleep(900);
    check('comments: k3 deleted, back on the comments', !s.comments.some((x) => x.id === 'k3') && (await page.locator(`${SHEET} [data-climb-comment="k3"]`).count()) === 0);
    // Report Ana's comment, then block Ana.
    await page.click(`${SHEET} [data-comment-menu="k1"]`);
    await page.getByRole('menuitem', { name: 'Report comment' }).click();
    await page.waitForSelector(`${SHEET} [data-report-form="climb_comment"]`);
    await page.click(`${SHEET} [data-reason="spam"]`);
    await sleep(600);
    const d = await shot(page, 'comments-report');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.waitForSelector(`${SHEET} [data-report-sent]`);
    await page.click(`${SHEET} [data-control="report-done"]`);
    await sleep(900);
    await page.click(`${SHEET} [data-comment-menu="k1"]`);
    await page.getByRole('menuitem', { name: 'Block' }).click();
    await page.waitForSelector(`${SHEET} [data-block-step]`);
    await sleep(800);
    const e = await shot(page, 'comments-block');
    await page.click(`${SHEET} [data-control="block"]`);
    await sleep(1200);
    check('comments: report and block reached the API, all inside the sheet at /climb/<id>', s.reports.length === 1 && s.reports[0].targetType === 'climb_comment' && s.blocks.length === 1 && new URL(page.url()).pathname === `/climb/${COMP}`, `${JSON.stringify(s.reports)} ${JSON.stringify(s.blocks)} ${new URL(page.url()).pathname}`);
    await o.ctx.close();
    await compose('10-comments-in-the-sheet', [
      { label: 'Posted', file: a },
      { label: 'Delete your own', file: c },
      { label: 'Report a comment', file: d },
      { label: 'Block its climber', file: e },
    ], 'Comments stay inside the climb sheet: post, delete your own (asks first, Delete in red), report a comment and block its climber with the shared forms. The avatars are the feed\'s grey glass ones: yours is no longer purple.');
  },

  /** 11: the kit's rows in place of the forks: Other climbs on this wall (the grade chip as leading) and Your attempts. */
  async rows() {
    const o = await climbSheet(COMP, { sent: [COMP], flashed: [], tries: { [COMP]: 2 } });
    const { page } = o;
    await page.click(`${SHEET} [data-row="other-climbs"]`);
    await page.waitForSelector(`${SHEET} [data-other-climbs] [data-climb-row]`);
    await sleep(900);
    const tag = await page.locator(`${SHEET} [data-climb-row]`).first().evaluate((e) => `${e.tagName} ${e.className.split(' ')[0]}`);
    check('rows: a climb row is the kit row (vekt-glass-row button), data-climb-row kept', tag === 'BUTTON vekt-glass-row', tag);
    const a = await shot(page, 'rows-others');
    await page.click(`${SHEET} [data-control="back"]`);
    await sleep(700);
    await page.click(`${SHEET} [data-row="attempts"]`);
    await page.waitForSelector(`${SHEET} [data-attempts]`);
    await sleep(900);
    const c = await shot(page, 'rows-attempts');
    await o.ctx.close();
    await compose('11-kit-rows', [
      { label: 'Other climbs on this wall', file: a },
      { label: 'Your attempts', file: c },
    ], 'No row forks left in the climb sheet\'s pages: a climb is a SheetRow with its grade chip as the leading part, the send line is a SheetRow without a tap. The tries row and the comment rows hold their own buttons, so they stay plain rows inside SheetRows (a SheetRow is a button).');
  },

  /** 12: the switch off: the old climb page with its rating panel and Add to list, as before. */
  async switchoff() {
    const o = await open(`/climb/${COMP}?mapfirst=0`, { sent: [COMP], ratings: { [COMP]: { mine: { stars: 4, gradeVote: 1 }, others: others(9) } }, lists: [{ id: 'a', name: 'Warm ups', public: false, count: 3, updatedAt: NOW, has: true }] }, { mapFirst: false });
    const { page } = o;
    await page.waitForSelector('[data-climb-rating]', { timeout: 20000 });
    await sleep(1500);
    await page.locator('[data-climb-rating]').scrollIntoViewIfNeeded();
    await sleep(600);
    const off = await page.evaluate(() => ({ sheet: document.querySelectorAll('[data-sheet]').length, stars: document.querySelectorAll('[data-climb-rating] [data-star]').length, tab: !!document.querySelector('nav[aria-label="Main"]') }));
    check('switch off: the old climb page with its five stars, no glass sheet', off.sheet === 0 && off.stars === 5, JSON.stringify(off));
    const a = await shot(page, 'off-page');
    await page.click('[data-add-to-list]');
    await page.waitForSelector('[data-person-sheet] [data-add-to-list-rows]');
    await sleep(900);
    const c = await shot(page, 'off-lists');
    await o.ctx.close();
    await compose('12-switch-off', [
      { label: '?mapfirst=0: the climb page', file: a },
      { label: 'Add to list', file: c },
    ], 'Switch off, the climber side is as before: the old climb page with its rating panel (the same Remix star, now from the shared icon set) and the old Add to list sheet.');
  },

  /**
   * Not a still: the half fold. At half height the kit's sheet (design/sheetKit) keeps its lower part below the screen,
   * and a wheel or a drag on the page moves nothing, so the two long lists open at full height; through a comment's own
   * step and back, the sheet comes back to half.
   */
  async halffold() {
    const o = await climbSheet(COMP, { sent: [COMP] });
    const { page } = o;
    const detent = () => page.locator(SHEET).getAttribute('data-detent');
    await page.mouse.move(195, 760);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 400);
    await page.mouse.move(195, 780);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(195, 780 - i * 40, { steps: 2 });
    await page.mouse.up();
    await sleep(900);
    check('halffold: at half, a wheel and a drag on the climb page leave the sheet at half (only the grabber or header moves it)', (await detent()) === 'half');
    await page.click(`${SHEET} [data-row="comments"]`);
    await page.waitForSelector(`${SHEET} [data-climb-comment="k4"]`);
    await sleep(900);
    const k4 = await page.locator(`${SHEET} [data-comment-menu="k4"]`).boundingBox();
    check('halffold: the comments open at full height, the last comment\'s menu on screen', (await detent()) === 'full' && k4.y + k4.height <= 844, `${await detent()} ${Math.round(k4.y + k4.height)}`);
    await page.click(`${SHEET} [data-comment-menu="k3"]`);
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.waitForSelector(`${SHEET} [data-comment-confirm]`);
    await sleep(600);
    await page.click(`${SHEET} [data-control="keep"]`);
    await page.waitForSelector(`${SHEET} [data-climb-comments]`);
    await sleep(700);
    const mid = await detent();
    await page.click(`${SHEET} [data-control="back"]`);
    await page.waitForSelector(`${SHEET} [data-row="comments"]`);
    await sleep(900);
    check('halffold: Delete, Keep: still full on the comments; Back to the climb: half again', mid === 'full' && (await detent()) === 'half', `${mid} then ${await detent()}`);
    await o.ctx.close();
    const arch = SST.climbs.find((c) => SST.walls.find((w) => w.id === c.wallId)?.name === 'Arch');
    const o2 = await climbSheet(arch.id, {});
    await o2.page.click(`${SHEET} [data-row="other-climbs"]`);
    await o2.page.waitForSelector(`${SHEET} [data-other-climbs] [data-climb-row]`);
    await sleep(900);
    const rows = o2.page.locator(`${SHEET} [data-climb-row]`);
    await rows.last().scrollIntoViewIfNeeded();
    await sleep(500);
    const last = await rows.last().boundingBox();
    check('halffold: On this wall (Arch, 25 others) opens at full height and its last climb scrolls on screen', (await o2.page.locator(SHEET).getAttribute('data-detent')) === 'full' && (await rows.count()) === 25 && last.y + last.height <= 844, `${await rows.count()} rows, last ends at ${Math.round(last.y + last.height)}`);
    await o2.ctx.close();
  },

  /** 05: the mock-up's optional layer after a log (R4 details), beside the build's Your take. */
  async mockup() {
    const lab = await open('/lab/halftone-map?v=r4&s=details', {}, { mapFirst: false });
    await lab.page.waitForSelector('[data-details-done]', { timeout: 20000 });
    await sleep(2500);
    const a = await shot(lab.page, 'mock-details');
    await lab.ctx.close();
    await compose('05-mockup-details-vs-take', [
      { label: 'Mock-up R4 (s=details)', file: a },
      { label: 'Build: Your take', file: `${RAW}/take-page.png` },
    ], 'R4\'s optional layer after a log ("Optional. Add what you like.", Rating, Softer / As set / Harder) is where the wording comes from. The approved r7 to r9 mock-ups have no such page, so the build uses the kit\'s pieces: R9\'s star on a glass track, and the kit\'s pick-list rows for the grade.');
  },

  // ----- the review's fixes (13 to 16) -----

  /** 13: a send still held for Undo, then the Rating stat: the stat posts the send, as the row does, and the stars come at once. */
  async held() {
    const o = await climbSheet(COMP, { ratings: { [COMP]: { mine: null, others: others(18) } } });
    const { page, s } = o;
    await page.click(`${SHEET} [data-control="log"]`);
    await page.waitForSelector(`${SHEET} [data-row="take"]`, { timeout: 3000 });
    await sleep(500);
    check('held: the send is held for Undo (nothing posted yet)', s.posts.length === 0, s.posts.length);
    const a = await shot(page, 'held-sheet');
    const t0 = Date.now();
    await page.click(`${SHEET} button[data-climb-stat="rating"]`);
    await page.waitForSelector(`${SHEET} [data-take="open"]`, { timeout: 5000 });
    const ms = Date.now() - t0;
    check('held: the Rating stat posted the held send and the stars came well inside the 6 s Undo window', s.posts.length === 1 && ms < 2000, `${ms} ms, ${s.posts.length} post`);
    await sleep(700);
    const c = await shot(page, 'held-take');
    await o.ctx.close();
    await compose('13-held-send-rating-stat', [
      { label: 'Log a send: held for Undo', file: a },
      { label: `Rating stat: the stars (${(Math.ceil(ms / 100) / 10).toFixed(1)} s)`, file: c },
    ], 'Review fix. Blue V1, Comp Wall 13, 18 ratings. Before, the Rating stat pushed Your take without posting a send still held for Undo, so the page said "Saving your send" until the 6 s window closed (5.2 s in the click-through). It now posts it, as the Rate this climb row does.');
  },

  /** 14: a taken-down climb with no send: no Log on the sheet, so Your take no longer asks for one. */
  async takendown() {
    const o = await climbSheet(COMP, { ratings: { [COMP]: { mine: null, others: others(18) } }, over: (id, p) => ({ ...p, live: false }) });
    const { page } = o;
    await page.waitForSelector(`${SHEET} [data-climb-retired]`);
    const a = await shot(page, 'down-sheet');
    await page.click(`${SHEET} button[data-climb-stat="rating"]`);
    await page.waitForSelector(`${SHEET} [data-take="takenDown"]`, { timeout: 5000 });
    await sleep(900);
    const line = await page.locator(`${SHEET} [data-take-line]`).textContent();
    check('takendown: the line says who can rate it', line === 'This climb has been taken down. Only climbers who sent it can rate it.', line);
    const c = await shot(page, 'down-take');
    await o.ctx.close();
    await compose('14-taken-down', [
      { label: 'Taken down, not sent', file: a },
      { label: 'Rating stat: Your take', file: c },
    ], 'Review fix. A climb off the wall has no Log on the sheet, but Your take said "Log a send to rate this climb." It now says only climbers who sent it can rate it, which is the worker\'s rule (a live send of the climb).');
  },

  /** 15: the worker has the send but has not counted it for rating: the page asks again, then says the send is on the phone. */
  async queued() {
    const o = await climbSheet(COMP, { sent: [COMP], ratings: { [COMP]: { mine: null, others: others(18) } }, over: (id, p) => ({ ...p, rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null } }) });
    const { page } = o;
    await page.click(`${SHEET} [data-row="take"]`);
    await page.waitForSelector(`${SHEET} [data-take="saving"]`, { timeout: 5000 });
    await sleep(900);
    const a = await shot(page, 'queued-saving');
    await page.waitForFunction(() => /saved on this phone/.test(document.querySelector('[data-sheet="climb"] [data-take-line]')?.textContent ?? ''), null, { timeout: 30000 });
    await sleep(500);
    const line = await page.locator(`${SHEET} [data-take-line]`).textContent();
    check('queued: after the waits the line says the send is on the phone', line === 'Your send is saved on this phone. You can rate it once it syncs.', line);
    const c = await shot(page, 'queued-gaveup');
    await o.ctx.close();
    await compose('15-send-not-counted-yet', [
      { label: 'Saving your send', file: a },
      { label: 'After the waits', file: c },
    ], 'Review fix (wording). While the server has not counted a send for rating, the page asks for the climb at once and then every 2 s, ten times; then it says the send is saved on this phone, in the words the map uses for a queued send, instead of "has not reached the server yet".');
  },

  /** 16: the map's flick, then Add details, with the climb's sheet opened earlier (its page cached from before the send). */
  async stale() {
    const o = await open('/?view=individual', { gameOff: true });
    const { page } = o;
    await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]', { state: 'attached', timeout: 20000 });
    await page.waitForFunction(() => document.querySelectorAll('[data-loadin]').length === 0, null, { timeout: 10000 });
    await sleep(800);
    await page.mouse.move(195, 422);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
    await page.waitForSelector('[data-left-climb]', { timeout: 8000 });
    await sleep(1200);
    const mark = await page.locator('[data-left-climb]').evaluateAll((els) => {
      const ok = els.flatMap((e) => {
        const r = e.getBoundingClientRect();
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
        return x > 60 && x < innerWidth - 60 && y > 120 && y < innerHeight - 200 && document.elementFromPoint(x, y)?.closest('[data-left-climb]') === e ? [{ id: e.getAttribute('data-climb-id'), x, y }] : [];
      });
      return ok.reduce((m, k) => (Math.hypot(k.x - 195, k.y - 422) < Math.hypot(m.x - 195, m.y - 422) ? k : m));
    });
    // Look at the climb first: its page is cached from before the send.
    await page.mouse.click(mark.x, mark.y);
    await page.waitForSelector(`${SHEET} [data-climb-sheet]`, { timeout: 8000 });
    await sleep(900);
    await page.click(`${SHEET} [data-control="close"]`);
    await sleep(1200);
    await page.mouse.move(mark.x, mark.y);
    await page.mouse.down();
    await sleep(380);
    const petal = await page.locator('[data-petal="send"] [data-petal-label]').boundingBox();
    await page.mouse.move(petal.x + petal.width / 2, petal.y + petal.height / 2, { steps: 6 });
    await sleep(120);
    await page.mouse.up();
    await page.waitForSelector('[data-log-bar="send"] [data-log-details]', { timeout: 4000 });
    await sleep(500);
    const a = await shot(page, 'stale-bar');
    const t0 = Date.now();
    await page.click('[data-log-details]');
    await page.waitForSelector(`${SHEET} [data-take="open"]`, { timeout: 8000 });
    const ms = Date.now() - t0;
    check('stale: Add details reaches the stars without the 2 s wait', ms < 1500 && new URL(page.url()).hash === '#rate', `${ms} ms ${page.url()}`);
    await sleep(800);
    const c = await shot(page, 'stale-take');
    await o.ctx.close();
    await compose('16-add-details-after-the-sheet', [
      { label: 'Flick: Sent, Add details', file: a },
      { label: `Add details: the stars (${(Math.ceil(ms / 100) / 10).toFixed(1)} s)`, file: c },
    ], 'Review fix. With the climb\'s sheet opened before the flick, its cached page still said the climber could not rate, and Add details showed "Saving your send" for 2 s although the server had the send. The page now asks for the climb at once, then every 2 s.');
  },
};

const want = process.argv.slice(2);
try {
  for (const [name, fn] of Object.entries(shots)) {
    if (want.length && !want.includes(name)) continue;
    try {
      await fn();
    } catch (e) {
      check(`${name} ran`, false, String(e).split('\n').filter((l) => /Error|waiting for|intercept|visible|viewport|stable|scroll/.test(l)).slice(0, 6).join(' / '));
    }
  }
} finally {
  await b.close();
  console.log(checks.join('\n'));
  console.log(errors.length ? `console errors (${errors.length}):\n${[...new Set(errors)].join('\n')}` : 'no console errors');
}
