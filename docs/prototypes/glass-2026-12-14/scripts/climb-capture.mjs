// Stills of the glass climb sheet, zone card and flick, each beside the mock-up's same state where it has one.
// Mock-up: /lab/halftone-map?v=r9&g=2 (R7's climb sheet, v8 zone card, the flick). Build: /lab/preview/climb (the sheet and
// the card over the map-first map) and /?mapfirst=1 (the flick on the real map). 390x844 at DPR 2, GPU raster, e2e Silver
// Street data, a signed-in climber; the API is mocked here (route interception), nothing reaches a server.
//   node climb-capture.mjs [names...]      PORT=5302; JPEGs to docs/prototypes/glass-2026-12-14/climb/, raw PNGs to $RAW
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-climb';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5302';
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/climb`;
const RAW = process.env.RAW ?? '/private/tmp/claude-501/s/093841890009/scratchpad/climb-raw';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(RAW, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const GYM = JSON.parse(sst);
const SHOWN = { 'Zone 13': 'Comp Wall 13', 'Zone 6': 'Hummingbird 6', Starboard: 'Pearl Starboard' };

const COMP = { id: 'sst-c2234288', wall: 'sst-w4500' }; // Blue V1, Comp Wall 13
const HUMMINGBIRD = { id: 'sst-c2253625', wall: 'sst-w4487' }; // Green V7, Hummingbird 6
const PEARL = { id: 'sst-c2238395', wall: 'sst-w4510' }; // Black V6, Pearl Starboard
const NOW = Date.now();
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const person = (userId, name) => ({ userId, name, ink: null, grade: null, followable: true, following: false });
const COMMENTS = {
  items: [
    { id: 'k1', author: person('u2', 'Ana'), body: 'Left hand on the sloper first, then the rest goes.', at: NOW - 3 * 3600e3, own: false },
    { id: 'k2', author: person('u3', 'Jo'), body: 'The top is the hard bit.', at: NOW - 26 * 3600e3, own: false },
    { id: 'k3', author: person('u1', 'Mathew'), body: 'Heel hook at the start helps.', at: NOW - 2 * 864e5, own: true },
    { id: 'k4', author: person('u4', 'Sam'), body: 'Fun one.', at: NOW - 4 * 864e5, own: false },
  ],
  total: 4,
  nextCursor: null,
};

const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

/** The climb page the worker would send, from the e2e fixture. */
function climbPage(id, { youSent = false, flash = false, crowd = { average: 4.2, count: 18 }, project = false } = {}) {
  const c = GYM.climbs.find((x) => x.id === id);
  const w = GYM.walls.find((x) => x.id === c.wallId);
  const me = youSent ? [{ id: 'u1', name: 'Mathew', at: NOW - 2 * 864e5, flash }] : [];
  return {
    id, gymSlug: 'sst', wallId: c.wallId, wallName: SHOWN[w.name] ?? w.name, grade: c.grade, gradeNumeric: c.gradeNumeric, kind: 'boulder', holdColor: c.holdColor, holdColor2: c.holdColor2,
    setDate: w.setStartedAt, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 12, recentSenders: me, youSent, youProject: project, live: true,
    rating: { canRate: youSent, canVoteGrade: true, mine: null, stars: null, grade: null },
    crowdStars: crowd,
  };
}

const errors = [];
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

/**
 * A fresh context (its own localStorage: the mock-up never sees the map-first switch) with the API mocked.
 * `sent` / `flashed`: climb ids the climber has; `tries`: per climb; `week`: sends this week per climb; `crowd`: crowdStars.
 * Sends, tries and project taps are kept as the worker keeps them (so the refetches after them agree); `posts` and `puts`
 * collect what reached /api/log and the project switch. `logFails`: /api/log answers 404.
 */
async function open(url, { sent = [], flashed = [], tries = {}, week = {}, crowd, w = 390, h = 844, project = [], posts = [], puts = [], logFails = false, signedIn = true, lists = [], reports = [], blocks = [] } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  if (!url.startsWith('/lab/halftone-map')) {
    await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
    await page.route('**/api/gyms/sst', (r) => json(r, sst));
    await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: NOW }));
    await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
    await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date(NOW - 7 * 864e5).toISOString(), climbs: week }));
    await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
    await page.route('**/api/me/projects', (r) => json(r, { open: [], sent: [], tries: 0 }));
    await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
    // Your lists, with `has` for the climb asked about; a PUT or DELETE on a list's climb is kept, as the worker keeps it.
    await page.route('**/api/me/lists?*', (r) => json(r, { lists }));
    await page.route('**/api/lists/*/climbs/*', (r) => {
      const id = new URL(r.request().url()).pathname.split('/').at(-3);
      const l = lists.find((x) => x.id === id);
      if (l) l.has = r.request().method() === 'PUT';
      return json(r, { ok: true });
    });
    await page.route('**/api/reports', (r) => (reports.push(r.request().postDataJSON()), json(r, { ok: true })));
    await page.route('**/api/blocks', (r) => (blocks.push(r.request().postDataJSON()), json(r, { ok: true })));
    await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: sent, flashedIds: flashed }));
    await page.route('**/api/me/climbs?*', (r) => {
      const ids = new Set([...Object.keys(tries), ...project]);
      return json(r, { climbs: Object.fromEntries([...ids].map((id) => [id, { tries: tries[id] ?? 0, project: project.includes(id) }])) });
    });
    await page.route('**/api/climbs/*', (r) => {
      const id = new URL(r.request().url()).pathname.split('/').pop();
      return json(r, climbPage(id, { youSent: sent.includes(id), flash: flashed.includes(id), crowd, project: project.includes(id) }));
    });
    await page.route('**/api/climbs/*/project', (r) => {
      const id = new URL(r.request().url()).pathname.split('/').at(-2);
      const on = r.request().postDataJSON()?.on === true;
      puts.push({ id, on });
      if (on && !project.includes(id)) project.push(id);
      if (!on && project.includes(id)) project.splice(project.indexOf(id), 1);
      return json(r, { ok: true });
    });
    await page.route('**/api/log', (r) => {
      const req = r.request().postDataJSON();
      posts.push(req);
      if (logFails) return json(r, { error: 'not found' }, 404);
      for (const s of req.sends) {
        if (!sent.includes(s.climbId)) sent.push(s.climbId);
        if (s.isFlash && !flashed.includes(s.climbId)) flashed.push(s.climbId);
      }
      return json(r, {
        accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 10 })),
        rejected: [],
        tier: { tier: 'BASE', provisional: true },
      });
    });
    await page.route('**/api/climbs/*/comments', (r) => json(r, COMMENTS));
    // A try is kept, as the worker keeps it, so the refetch after it counts it.
    await page.route('**/api/climbs/*/tries', (r) => {
      const id = new URL(r.request().url()).pathname.split('/').at(-2);
      tries[id] = Math.max(0, (tries[id] ?? 0) + (r.request().postDataJSON()?.delta ?? 0));
      return json(r, { tries: tries[id] });
    });
    await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  }
  await page.goto(`http://localhost:${PORT}${url}`);
  return { ctx, page };
}

// ----- the mock-up -----
const LAB = '/lab/halftone-map?v=r9&g=2';
async function labAt(wallId) {
  const s = await open(LAB);
  await s.page.waitForSelector('[data-world-overlay]');
  await sleep(1500);
  await s.page.evaluate((id) => window.__htmWall(id), wallId);
  await sleep(2600);
  return s;
}
async function labSheet(climb, { log = false } = {}) {
  const s = await labAt(climb.wall);
  await s.page.locator(`[data-chip-wall][data-climb-id="${climb.id}"]`).first().click({ force: true });
  await sleep(1300);
  if (log) {
    await s.page.locator('[data-control="log"]').click();
    await sleep(900);
  }
  const week = await s.page.evaluate(() => {
    const k = [...document.querySelectorAll('div')].find((d) => d.textContent === 'This week' && d.nextElementSibling);
    return k ? parseInt(k.nextElementSibling.textContent, 10) : 0;
  });
  return { ...s, week };
}
/** Press on an element, hold for the menu, slide to a spot (or stay), screenshot with the finger still down. */
async function holdAt(page, box, to) {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await sleep(700);
  if (to) {
    await page.mouse.move(x + (to[0] - x) / 2, y + (to[1] - y) / 2, { steps: 4 });
    await page.mouse.move(to[0], to[1], { steps: 4 });
    await sleep(500);
  }
}
/** The Send petal's centre, in page px, from its label. */
async function sendPetal(page) {
  const label = page.locator('[data-petal="send"] [data-petal-label]');
  const bx = await label.boundingBox();
  return [bx.x + bx.width / 2, bx.y + bx.height / 2 - 14];
}

// ----- the build -----
async function buildSheet(climb, opts) {
  const s = await open(`/lab/preview/climb?c=${climb.id}`, opts);
  await s.page.waitForSelector('[data-sheet="climb"] [data-climb-sheet]');
  await s.page.evaluate(() => document.fonts.ready);
  await sleep(2600);
  return s;
}

// ----- one labelled image: mock-up left, build right (or the build alone) -----
async function compose(name, panels, caption) {
  const imgs = panels.map((p) => ({ ...p, src: `data:image/png;base64,${fs.readFileSync(p.file).toString('base64')}` }));
  const ctx = await b.newContext({ viewport: { width: 390 * imgs.length + 24 * (imgs.length + 1), height: 844 + 96 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#0b0b0d;color:#e9e8ee;font:600 14px -apple-system,Helvetica,sans-serif">
    <div style="display:flex;gap:24px;padding:16px 24px 0">${imgs
      .map((p) => `<figure style="margin:0;width:390px"><figcaption style="height:28px">${p.label}</figcaption><img src="${p.src}" style="width:390px;height:844px;display:block;border-radius:6px"></figure>`)
      .join('')}</div>
    <p style="margin:10px 24px 0;padding-bottom:14px;font-weight:400;color:#a4a3ab">${caption}</p></body></html>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  let q = 82;
  for (;;) {
    await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: q, fullPage: true });
    if (fs.statSync(`${OUT}/${name}.jpg`).size < 400 * 1024 || q <= 40) break;
    q -= 8;
  }
  await ctx.close();
  console.log(`${name}.jpg ${Math.round(fs.statSync(`${OUT}/${name}.jpg`).size / 1024)} KB (q ${q})`);
}
const shot = async (page, name) => {
  const file = `${RAW}/${name}.png`;
  await page.screenshot({ path: file });
  return file;
};

const facts = [];
const fact = async (page, label) => {
  const f = await page.evaluate(() => {
    const sheet = document.querySelector('[data-sheet="climb"]');
    if (!sheet) return null;
    const stat = (k) => sheet.querySelector(`[data-climb-stat="${k}"]`)?.textContent ?? null;
    const tile = sheet.querySelector('[data-control="log"]');
    return {
      title: sheet.querySelector('h2')?.textContent,
      sub: sheet.querySelector('h2 + p')?.textContent ?? null,
      tile: tile?.textContent,
      tileBg: tile ? getComputedStyle(tile).backgroundColor : null,
      tiles: [...sheet.querySelectorAll('[data-log-state] [data-control]')].map((t) => t.getAttribute('data-control')).join(','),
      week: stat('week'),
      you: stat('you'),
      rating: stat('rating'),
      rows: [...sheet.querySelectorAll('[data-row]')].map((r) => r.textContent).join(' | '),
      grabber: getComputedStyle(sheet.querySelector('.vekt-glass-grabber')).backgroundColor,
      titleWeight: getComputedStyle(sheet.querySelector('h2')).fontWeight,
    };
  });
  facts.push(`${label}: ${JSON.stringify(f)}`);
  return f;
};

const shots = {
  async 'sheet-comp-notyet'() {
    const lab = await labSheet(COMP);
    const a = await shot(lab.page, 'lab-comp');
    await lab.ctx.close();
    const s = await buildSheet(COMP, { week: { [COMP.id]: lab.week } });
    await fact(s.page, 'comp not yet');
    const c = await shot(s.page, 'build-comp');
    await s.ctx.close();
    await compose('01-sheet-comp-not-yet', [{ label: 'Mock-up (r9)', file: a }, { label: 'Build', file: c }], 'Blue V1, Comp Wall 13, not yet sent: teal Log a send. No Beta tile or Beta video row while beta video is off (R2). "set N days ago" counts calendar days from the zone card\'s date (18 Oct); the mock-up rounds 24-hour spans, one less just after midnight.');
  },
  async 'sheet-hummingbird-sent'() {
    const lab = await labSheet(HUMMINGBIRD, { log: true });
    const a = await shot(lab.page, 'lab-hummingbird');
    await lab.ctx.close();
    const s = await buildSheet(HUMMINGBIRD, { sent: [HUMMINGBIRD.id], tries: { [HUMMINGBIRD.id]: 2 }, week: { [HUMMINGBIRD.id]: lab.week } });
    await fact(s.page, 'hummingbird sent');
    const c = await shot(s.page, 'build-hummingbird-sent');
    await s.ctx.close();
    const f = await buildSheet(HUMMINGBIRD, { sent: [HUMMINGBIRD.id], flashed: [HUMMINGBIRD.id], week: { [HUMMINGBIRD.id]: lab.week } });
    await fact(f.page, 'hummingbird flashed');
    const d = await shot(f.page, 'build-hummingbird-flashed');
    await f.ctx.close();
    await compose('02-sheet-hummingbird-sent', [{ label: 'Mock-up (r9), after Log a send', file: a }, { label: 'Build, sent after 2 tries', file: c }], 'Green V7, Hummingbird 6, sent: the tile is blue (Hummingbird) and reads Sent. 2 tries plus the send make 3 attempts, so You reads Sent (the mock-up\'s You reads Flashed after its tap).');
    await compose('03-sheet-hummingbird-flashed', [{ label: 'Mock-up (r9), after Log a send', file: a }, { label: 'Build, flashed', file: d }], 'Green V7, Hummingbird 6, flashed: the build\'s tile and You both read Flashed, the tile with the flash icon the flick uses. The mock-up\'s tile always reads Sent; only its You cell says Flashed.');
  },
  async 'sheet-pearl-sent'() {
    const lab = await labSheet(PEARL, { log: true });
    const a = await shot(lab.page, 'lab-pearl');
    await lab.ctx.close();
    const s = await buildSheet(PEARL, { sent: [PEARL.id], tries: { [PEARL.id]: 4 }, week: { [PEARL.id]: lab.week } });
    await fact(s.page, 'pearl sent');
    const c = await shot(s.page, 'build-pearl-sent');
    await s.ctx.close();
    await compose('04-sheet-pearl-sent', [{ label: 'Mock-up (r9), after Log a send', file: a }, { label: 'Build, sent', file: c }], 'Black V6, Pearl Starboard, sent: the tile is Pearl white with dark text.');
  },
  async rating() {
    const lab = await labSheet(COMP);
    const a = await shot(lab.page, 'lab-rating');
    await lab.ctx.close();
    const two = await buildSheet(COMP, { week: { [COMP.id]: lab.week }, crowd: null });
    await fact(two.page, 'rating from 2 (server sends null)');
    const c = await shot(two.page, 'build-rating-2');
    await two.ctx.close();
    const many = await buildSheet(COMP, { week: { [COMP.id]: lab.week }, crowd: { average: 4.2, count: 18 } });
    await fact(many.page, 'rating from 18');
    const d = await shot(many.page, 'build-rating-18');
    await many.ctx.close();
    await compose('05-rating-2-and-18', [{ label: 'Mock-up (r9): always 4.2 (18)', file: a }, { label: 'Build, 2 ratings: hidden', file: c }, { label: 'Build, 18 ratings', file: d }], 'Owner rule: the average shows to everyone from 3 ratings. With 2 the server sends no average and the Rating cell, label too, is left out.');
  },
  async 'zone-card'() {
    const lab = await labAt(COMP.wall);
    const label = lab.page.locator(`[data-zone-hold="${COMP.wall}"]`).first();
    await holdAt(lab.page, await label.boundingBox());
    await lab.page.mouse.up();
    await sleep(900);
    const a = await shot(lab.page, 'lab-zone');
    await lab.ctx.close();
    // A touch on the map first, as the hold on the label that opens the card on a phone is: the map takes focus from the
    // touch, and the row the card then focuses shows no keyboard focus light (with no touch, Chromium lights it as if Tab
    // had put it there). The touch waits for the glide to the wall to settle, so it cannot stop it.
    const s = await open(`/lab/preview/climb?zone=${COMP.wall}`, { sent: [], week: {} });
    await s.page.waitForSelector('[data-walls] [data-wall-id]', { timeout: 8000 });
    await sleep(700);
    // The zone's label, the one the card is held out of (its count while zoomed out, its name once close).
    const where = (id) => {
      const el = document.querySelector(`[data-zone-count="${id}"]`) ?? document.querySelector(`[data-wall-name="${id}"]`);
      const r = el?.getBoundingClientRect();
      return r ? `${Math.round(r.x)},${Math.round(r.y)}` : '';
    };
    for (let i = 0, was = ''; i < 30; i++) {
      const now = await s.page.evaluate(where, COMP.wall);
      if (now && now === was) break;
      was = now;
      await sleep(150);
    }
    await s.page.mouse.click(8, 8);
    await s.page.waitForSelector(`[data-zone-card="${COMP.wall}"]`, { timeout: 8000 });
    await sleep(900);
    facts.push(`zone card focus on Show its climbs: ${await s.page.evaluate(() => `${document.activeElement?.hasAttribute('data-zone-open')}, focus light ${document.activeElement?.matches(':focus-visible')}`)}`);
    const c = await shot(s.page, 'build-zone');
    await s.page.locator('[data-zone-open]').click();
    await sleep(900);
    const d = await shot(s.page, 'build-zone-list');
    facts.push(`zone card rows: ${await s.page.locator('[data-zone-climbs] [data-climb-row]').count()}`);
    await s.ctx.close();
    await compose('06-zone-card', [{ label: 'Mock-up (r9), held label', file: a }, { label: 'Build', file: c }, { label: 'Build, Show its climbs', file: d }], 'Comp Wall 13 zone card: the zone colour dot, climbs, grades and set date; Show its climbs opens the climbs as rows, a row opens that climb.');
  },
  async stepper() {
    const s = await buildSheet(COMP, { week: { [COMP.id]: 9 } });
    await s.page.locator('[data-row="attempts"]').click();
    await sleep(900);
    const a = await shot(s.page, 'build-stepper-0');
    await s.page.locator('[data-control="try-more"]').click();
    await sleep(900);
    facts.push(`tries after one +: ${await s.page.locator('[data-tries]').getAttribute('data-tries')}`);
    const c = await shot(s.page, 'build-stepper-1');
    await s.ctx.close();
    await compose('13-tries-stepper', [{ label: 'Your attempts, not yet sent', file: a }, { label: 'After one tap on +', file: c }], 'Before the send the tries step up and down (the minus is dimmed at 0). After the send they stay as they were (picture 10): a try only counts before the send.');
  },
  async log() {
    const sheetFacts = (page) =>
      page.evaluate(() => {
        const line = document.querySelector('[data-sheet-log]');
        const text = (sel) => document.querySelector(sel)?.textContent ?? null;
        return `line ${line?.getAttribute('data-sheet-log') ?? 'none'} "${line?.textContent ?? ''}" · tile ${text('[data-control="log"]')} · you ${text('[data-climb-stat="you"]')} · project tile ${text('[data-control="project"]')}`;
      });
    const sends = (posts) => JSON.stringify(posts.flatMap((p) => p.sends.map((x) => ({ climbId: x.climbId, isFlash: x.isFlash }))));

    // A plain tap: held with Undo, then posted once after 6 s, and the line says it is saved.
    const posts = [];
    const s = await buildSheet(COMP, { week: { [COMP.id]: 9 }, posts });
    await s.page.locator('[data-control="log"]').click();
    await sleep(600);
    facts.push(`log tapped: ${await sheetFacts(s.page)} · posts ${posts.length}`);
    const a = await shot(s.page, 'build-log-held');
    await s.page.waitForSelector('[data-sheet-log="saved"]', { timeout: 15000 });
    await sleep(400);
    facts.push(`6 s on: ${await sheetFacts(s.page)} · posts ${posts.length} ${sends(posts)}`);
    const b = await shot(s.page, 'build-log-saved');
    await sleep(2500); // the refetches after the send
    facts.push(`after the refetches: ${await sheetFacts(s.page)} · posts ${posts.length}`);
    await s.ctx.close();

    // A tap, then the sheet closed at once: the held send posts then, once.
    const posts2 = [];
    const t = await buildSheet(PEARL, { week: {}, posts: posts2 });
    await t.page.locator('[data-control="log"]').click();
    await sleep(200);
    await t.page.locator('[data-sheet="climb"] [data-control="close"]').first().click();
    await sleep(2500);
    facts.push(`tap then close: posts ${posts2.length} ${sends(posts2)} · sheet still open ${await t.page.locator('[data-sheet="climb"]').count()}`);
    await t.ctx.close();

    // Project: one tap, one PUT, and You reads Projecting.
    const puts = [];
    const u = await buildSheet(HUMMINGBIRD, { week: {}, puts });
    await u.page.locator('[data-control="project"]').click();
    await sleep(1500);
    facts.push(`project tapped: puts ${JSON.stringify(puts)} · ${await sheetFacts(u.page)}`);
    const c = await shot(u.page, 'build-project');
    await u.ctx.close();

    // The server refuses the send (404): what the tile and the line say.
    const posts3 = [];
    const v = await buildSheet(COMP, { week: {}, posts: posts3, logFails: true });
    await v.page.locator('[data-control="log"]').click();
    await v.page.waitForFunction(() => ['failed', 'queued', 'saved', 'note'].includes(document.querySelector('[data-sheet-log]')?.getAttribute('data-sheet-log') ?? ''), null, { timeout: 15000 }).catch(() => undefined);
    await sleep(500);
    facts.push(`log refused (404): ${await sheetFacts(v.page)} · posts ${posts3.length}`);
    const d = await shot(v.page, 'build-log-refused');
    await v.ctx.close();

    await compose(
      '14-log-and-project',
      [
        { label: 'Log a send tapped: held, Undo', file: a },
        { label: '6 s later: posted once, saved', file: b },
        { label: 'Project tapped', file: c },
        { label: '/api/log answers 404: kept on the phone', file: d },
      ],
      'The sheet logs as the flick does: a tap holds the send for 6 s with Undo, then posts it once (closing the sheet posts it at once). Project is one tap. A send the server does not take stays on the phone, and the line says so (the log queue\'s own words, as on the flick\'s bar).',
    );
  },
  async 'flick-comp'() {
    await flick('07-flick-comp', COMP, 'Comp Wall 13: Blue V1 held, finger on Send. Build: kit glass petals, the picked petal and the ring round the grade in the zone teal.');
  },
  async 'flick-pearl'() {
    await flick('08-flick-pearl', PEARL, 'Pearl Starboard: Black V6 held, finger on Send. Build: the picked petal and the ring in Pearl white, dark text on it.');
  },
  async 'flick-off'() {
    // The switch off: the old map's flick, unchanged (the same climb, old look).
    const s = await open('/?mapfirst=0');
    await s.page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
    await sleep(2500);
    const c = await shot(s.page, 'build-mapfirst-off');
    await s.ctx.close();
    await compose('09-switch-off-map', [{ label: 'Build, ?mapfirst=0', file: c }], 'Map-first off: the old map loads as before. Its flick sets no zone colour, so it keeps the prototype grey glass (PetalMenu tests); petal-log.spec.ts drives that flick.');
  },
  async pages() {
    const s = await buildSheet(HUMMINGBIRD, { sent: [HUMMINGBIRD.id], tries: { [HUMMINGBIRD.id]: 2 }, week: { [HUMMINGBIRD.id]: 6 } });
    await s.page.locator('[data-row="attempts"]').click();
    await sleep(900);
    const a = await shot(s.page, 'build-attempts');
    await s.page.locator('[data-control="back"]').click();
    await sleep(700);
    await s.page.locator('[data-row="comments"]').click();
    await sleep(1100);
    const c = await shot(s.page, 'build-comments');
    await s.page.locator('[data-control="back"]').click();
    await sleep(700);
    await s.page.locator('[data-row="other-climbs"]').click();
    await sleep(900);
    const d = await shot(s.page, 'build-others');
    facts.push(`other climbs rows: ${await s.page.locator('[data-other-climbs] [data-climb-row]').count()}`);
    // A row opens that climb in the same sheet.
    await s.page.locator('[data-other-climbs] [data-climb-row]').first().click();
    await sleep(1100);
    facts.push(`after opening another climb: ${await s.page.locator('[data-sheet="climb"] h2').textContent()}`);
    await s.ctx.close();
    await compose('10-pages', [{ label: 'Your attempts', file: a }, { label: 'Comments', file: c }, { label: 'Other climbs on this wall', file: d }], 'Pages pushed inside the sheet with a back button (no mock-up: R7 draws only the rows).');
  },
  async menus() {
    const s = await buildSheet(COMP, { week: { [COMP.id]: 6 } });
    const posted = [];
    s.page.on('request', (r) => r.url().includes('/api/log') && r.method() === 'POST' && posted.push(r.url()));
    await s.page.locator('[data-control="more"]').click();
    await sleep(900);
    const a = await shot(s.page, 'build-more');
    await s.page.keyboard.press('Escape');
    await sleep(600);
    const tile = await s.page.locator('[data-control="log"]').boundingBox();
    await holdAt(s.page, tile);
    await s.page.mouse.up();
    await sleep(900);
    const c = await shot(s.page, 'build-log-hold');
    await s.page.locator('[data-menu-row="flash"]').click();
    await sleep(700);
    const d = await shot(s.page, 'build-flashed-held');
    facts.push(`after Flash from the hold: ${await s.page.locator('[data-sheet-log]').getAttribute('data-sheet-log')} · ${await s.page.locator('[data-control="log"]').textContent()} · undo ${await s.page.locator('[data-control="sheet-undo"]').count()}`);
    await s.page.locator('[data-control="sheet-undo"]').click();
    await sleep(700);
    facts.push(`after Undo: ${await s.page.locator('[data-control="log"]').textContent()} · logs posted ${posted.length}`);
    await s.ctx.close();
    const lab = await labSheet(COMP);
    await lab.page.locator('[data-control="more"]').click();
    await sleep(900);
    const m = await shot(lab.page, 'lab-more');
    await lab.ctx.close();
    await compose('11-menus', [{ label: 'Mock-up (r9), More', file: m }, { label: 'Build, More', file: a }, { label: 'Build, Log a send held', file: c }, { label: 'Build, flashed, Undo showing', file: d }], 'Three dots: Add to a list, Share, Report a problem. Holding Log a send offers Flash (first try) or Send; a send waits 6 s with Undo, as the flick does.');
  },
  async desktop() {
    const s = await open(`/lab/preview/climb?c=${HUMMINGBIRD.id}`, { sent: [HUMMINGBIRD.id], tries: { [HUMMINGBIRD.id]: 2 }, week: { [HUMMINGBIRD.id]: 6 }, w: 1280, h: 800 });
    await s.page.waitForSelector('[data-sheet="climb"] [data-climb-sheet]');
    await sleep(2600);
    await s.page.screenshot({ path: `${OUT}/12-desktop.jpg`, type: 'jpeg', quality: 70 });
    console.log(`12-desktop.jpg ${Math.round(fs.statSync(`${OUT}/12-desktop.jpg`).size / 1024)} KB`);
    await s.ctx.close();
  },
  // Review (2026-12-15): the pages the three dots open, in the kit, and signed out.
  async forms() {
    const lists = [
      { id: 'l1', name: 'Projects for winter', public: false, count: 4, updatedAt: NOW, has: true },
      { id: 'l2', name: 'Warm-ups', public: false, count: 9, updatedAt: NOW, has: false },
    ];
    const reports = [];
    const s = await buildSheet(COMP, { week: { [COMP.id]: 6 }, lists, reports });
    const more = async (row) => {
      await s.page.locator('[data-sheet="climb"] [data-control="more"]').click();
      await sleep(700);
      await s.page.locator(`[data-menu-row="${row}"]`).click();
      await sleep(1100);
    };
    await more('list');
    await s.page.locator('[data-row="list-l2"]').click();
    await sleep(900);
    facts.push(`lists: detent ${await s.page.locator('[data-sheet="climb"]').getAttribute('data-detent')} · Warm-ups now ${lists[1].has ? 'has it' : 'not'} · checked rows ${await s.page.locator('[data-sheet-lists] [aria-pressed="true"]').count()}`);
    const a = await shot(s.page, 'build-lists');
    const detent = () => s.page.locator('[data-sheet="climb"]').getAttribute('data-detent');
    await s.page.locator('[data-sheet="climb"] [data-control="back"]').click();
    await sleep(800);
    facts.push(`Back from lists: detent ${await detent()}`);
    await more('report');
    await s.page.locator('[data-row="reason-loose_hold"]').click();
    await s.page.locator('[data-report-form] textarea').fill('The blue sloper by the start turns.');
    await sleep(500);
    const send = await s.page.locator('[data-control="report-send"]').boundingBox();
    facts.push(`report: detent ${await s.page.locator('[data-sheet="climb"]').getAttribute('data-detent')} · Send at y ${Math.round(send.y)}..${Math.round(send.y + send.height)} of 844`);
    const c = await shot(s.page, 'build-report');
    await s.page.locator('[data-control="report-send"]').click();
    await s.page.waitForSelector('[data-report-sent]');
    await sleep(600);
    facts.push(`report sent: ${JSON.stringify(reports)}`);
    const d = await shot(s.page, 'build-report-sent');
    await s.page.locator('[data-control="report-done"]').click();
    await sleep(900);
    facts.push(`Done after the report: detent ${await detent()}, sheet on "${await s.page.locator('[data-sheet="climb"] h2').first().textContent()}"`);
    await s.ctx.close();
    // The same form at desktop width.
    const wide = await open(`/lab/preview/climb?c=${COMP.id}`, { week: { [COMP.id]: 6 }, w: 1280, h: 800 });
    await wide.page.waitForSelector('[data-sheet="climb"] [data-climb-sheet]');
    await sleep(2600);
    await wide.page.locator('[data-sheet="climb"] [data-control="more"]').click();
    await sleep(700);
    await wide.page.locator('[data-menu-row="report"]').click();
    await sleep(1100);
    await wide.page.locator('[data-row="reason-wrong_info"]').click();
    await sleep(500);
    const wideSend = await wide.page.locator('[data-control="report-send"]').boundingBox();
    facts.push(`desktop report: Send at y ${Math.round(wideSend.y)}..${Math.round(wideSend.y + wideSend.height)} of 800`);
    await wide.page.screenshot({ path: `${OUT}/17-desktop-report.jpg`, type: 'jpeg', quality: 70 });
    console.log(`17-desktop-report.jpg ${Math.round(fs.statSync(`${OUT}/17-desktop-report.jpg`).size / 1024)} KB`);
    await wide.ctx.close();
    const out = await buildSheet(COMP, { week: { [COMP.id]: 6 }, signedIn: false });
    await out.page.locator('[data-control="log"]').click();
    await sleep(900);
    const e = await shot(out.page, 'build-signed-out');
    await out.ctx.close();
    await compose(
      '15-lists-report-signed-out',
      [
        { label: 'Add to a list (Warm-ups tapped)', file: a },
        { label: 'Report a problem', file: c },
        { label: 'Report sent', file: d },
        { label: 'Signed out, Log a send tapped', file: e },
      ],
      'No mock-up for these pages (R7 draws the rows only). They use the kit: pick-list rows with check circles, the comment box\'s field, 50 px glass buttons; Add to a list and Report raise the sheet to full height so Send and Create and add can be reached. Sign in is a glass pill, as Undo is.',
    );
  },
  async 'comment-steps'() {
    const reports = [];
    const blocks = [];
    const s = await buildSheet(COMP, { week: { [COMP.id]: 6 }, reports, blocks });
    await s.page.locator('[data-row="comments"]').click();
    await sleep(1100);
    await s.page.locator('[data-comment-menu="k1"]').click();
    await sleep(800);
    const a = await shot(s.page, 'build-comment-menu');
    await s.page.locator('[data-menu-row="Report climber"]').click();
    await sleep(1100);
    await s.page.locator('[data-row="reason-harassment"]').click();
    await sleep(500);
    const c = await shot(s.page, 'build-report-climber');
    await s.page.locator('[data-control="report-send"]').click();
    await s.page.waitForSelector('[data-report-sent]');
    await sleep(600);
    const d = await shot(s.page, 'build-report-climber-sent');
    await s.page.locator('[data-control="report-block"]').click();
    await sleep(1000);
    const e = await shot(s.page, 'build-block');
    await s.page.locator('[data-control="block"]').click();
    await sleep(1200);
    facts.push(`comment steps: reports ${JSON.stringify(reports)} · blocks ${JSON.stringify(blocks)} · after Block the sheet shows "${await s.page.locator('[data-sheet="climb"] h2').first().textContent()}"`);
    await s.page.locator('[data-comment-menu="k3"]').click();
    await sleep(800);
    await s.page.locator('[data-menu-row="Delete"]').click();
    await sleep(1100);
    facts.push(`Block and Delete text: ${JSON.stringify(await s.page.evaluate(() => getComputedStyle(document.querySelector('[data-control="delete"]')).color))}`);
    const f = await shot(s.page, 'build-delete');
    await s.ctx.close();
    await compose(
      '16-comment-report-block',
      [
        { label: 'A comment\'s three dots', file: a },
        { label: 'Report Ana', file: c },
        { label: 'Report sent: Block or Done', file: d },
        { label: 'Block', file: e },
        { label: 'Your comment: Delete', file: f },
      ],
      'A comment\'s menu, then a climber\'s report and Block, and Delete on your own comment, pushed inside the sheet in the kit. The same reasons, calls and wording as the safety screens; Block and Delete in red.',
    );
  },
  // Escape, with a listener where the map-first sheet host listens (window, bubble): an open menu closes alone; a page
  // steps back and a page-less sheet closes, each marked handled so the host does nothing more.
  async escape() {
    const s = await buildSheet(COMP, { week: { [COMP.id]: 6 } });
    await s.page.evaluate(() => {
      window.__esc = [];
      window.addEventListener('keydown', (e) => e.key === 'Escape' && window.__esc.push(e.defaultPrevented));
    });
    const title = () => s.page.locator('[data-sheet="climb"] h2').first().textContent();
    await s.page.locator('[data-row="comments"]').click();
    await sleep(1100);
    await s.page.locator('[data-comment-menu="k1"]').click();
    await sleep(800);
    await s.page.keyboard.press('Escape');
    await sleep(800);
    facts.push(`Escape, comment menu open: menu ${await s.page.locator('[data-comment-actions]').count() ? 'still open' : 'closed'}, sheet on "${await title()}"`);
    await s.page.keyboard.press('Escape');
    await sleep(800);
    facts.push(`Escape on the comments page: sheet on "${await title()}"`);
    await s.page.keyboard.press('Escape');
    await sleep(900);
    facts.push(`Escape on the climb: sheets open ${await s.page.locator('[data-sheet="climb"]').count()} · defaultPrevented as the host sees it, in order: ${JSON.stringify(await s.page.evaluate(() => window.__esc))}`);
    await s.ctx.close();
  },
};

/** Holds a climb's mark until the flick opens, then slides onto the Send petal; the finger stays down. Returns where it started. */
async function holdToSend(page, climbId) {
  const box = await page.locator(`[data-chip-wall][data-climb-id="${climbId}"]`).first().boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await sleep(700);
  const to = await sendPetal(page);
  await page.mouse.move((x + to[0]) / 2, (y + to[1]) / 2, { steps: 4 });
  await page.mouse.move(to[0], to[1], { steps: 4 });
  await sleep(500);
  return [x, y];
}

async function flick(name, climb, caption) {
  const lab = await labAt(climb.wall);
  const [lx, ly] = await holdToSend(lab.page, climb.id);
  const a = await shot(lab.page, `lab-${name}`);
  await lab.page.mouse.move(lx, ly, { steps: 3 });
  await lab.page.mouse.up();
  await lab.ctx.close();
  const s = await open('/?mapfirst=1', { sent: [], week: {} });
  await s.page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
  await s.page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
  await sleep(1500);
  await s.page.locator(`[data-zone-count="${climb.wall}"] [data-count-zone]`).first().click({ force: true });
  await sleep(2800);
  const [x, y] = await holdToSend(s.page, climb.id);
  const glass = await s.page.evaluate(() => ({
    kit: document.querySelectorAll('[data-petal-glass="kit"]').length,
    hover: document.querySelector('[data-petal-hover]')?.getAttribute('data-petal'),
  }));
  facts.push(`${name}: kit petals ${glass.kit}, hovered ${glass.hover}`);
  const c = await shot(s.page, `build-${name}`);
  // Let go off every petal: nothing is logged.
  await s.page.mouse.move(x, y, { steps: 3 });
  await s.page.mouse.up();
  await s.ctx.close();
  await compose(name, [{ label: 'Mock-up (r9), held, on Send', file: a }, { label: 'Build, /?mapfirst=1, on Send', file: c }], caption);
}

const want = process.argv.slice(2);
try {
  for (const [name, run] of Object.entries(shots)) {
    if (want.length && !want.includes(name)) continue;
    try {
      await run();
    } catch (e) {
      console.log(`FAILED ${name}: ${e.message.split('\n')[0]}`);
    }
  }
} finally {
  await b.close();
}
console.log(facts.join('\n'));
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'console errors: none');
