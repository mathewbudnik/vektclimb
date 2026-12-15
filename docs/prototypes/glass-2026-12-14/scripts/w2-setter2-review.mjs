// The w2-setter2 reviewer's click-through (wave 2, 2026-12-15): every task item opened the way a setter would, with the
// map-first switch ON (localStorage vekt.mapfirst = '1') unless a probe says `off`, 390x844 at DPR 2, GPU raster, the
// setter API mocked (w2-setter2-mock.mjs). Prints one line of evidence per probe and keeps a still of each in OUT.
// node w2-setter2-review.mjs [probe names...]   (PORT=5404, OUT=a scratch folder, PREFIX= a name prefix for the stills)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { ENTRY_CLIMB, PINNED, TODAY, answer, installSetterApi } from './w2-setter2-mock.mjs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-setter2';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5404';
const OUT = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/w2s2r';
const PREFIX = process.env.PREFIX ?? '';
fs.mkdirSync(OUT, { recursive: true });
const T = 5000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const click = (sel) => async (p) => { await p.locator(sel).first().click({ timeout: T }); await sleep(700); };
const seq = (...acts) => async (p) => { for (const a of acts) await a(p); };
const SHEET = '[data-sheet="setter"]';
const PLANNED_WALL = 'sst-w4505';
const PLANNED_SET = `set-${PLANNED_WALL}-new`;
const ENTRY = `/setter/sst/wall/${PLANNED_WALL}?set=${PLANNED_SET}`;
const ENTRY_SLOT = ENTRY_CLIMB.replace(/-3$/, '-5');

// The Remix turn glyphs as appended to remixIcons.tsx, to compare with what the wall's turn buttons draw.
const ICONS = fs.readFileSync(`${ROOT}/apps/web/src/design/remixIcons.tsx`, 'utf8');
const glyph = (k) => ICONS.match(new RegExp(`\\n\\s*${k}: '([^']+)'`))?.[1];
const TURN = { clockwise: glyph('clockwise'), anticlockwise: glyph('anticlockwise') };

/** In the page: the open setter sheet's ways out (the header Close and any button named like a closer). */
const closers = () => {
  const sheet = [...document.querySelectorAll('[data-sheet="setter"]')].at(-1);
  if (!sheet) return 'no sheet';
  const head = sheet.querySelectorAll('[data-control="close"]').length;
  const named = [...sheet.querySelectorAll('button, a')]
    .filter((el) => !el.closest('[role="alert"]') && !el.matches('[data-control="close"]'))
    .map((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim())
    .filter((n) => /^(close|cancel|done|×|back|skip|not now|dismiss)$/i.test(n));
  const foot = sheet.querySelector('.sticky.-bottom-10');
  const footText = foot ? (foot.innerText.trim().replace(/\s+/g, ' ') || 'EMPTY FOOTER') : 'no footer';
  return `head close ${head}, other closers [${named.join(', ')}], footer: ${footText.slice(0, 60)}`;
};

/** In the page: the row looks in `scope` (rows drawn with the kit's .vekt-glass-row), grouped by height/padding/type size. */
const rowCensus = (scope) => {
  const root = scope ? [...document.querySelectorAll(scope)].at(-1) : document;
  if (!root) return 'no scope';
  const looks = new Map();
  for (const el of root.querySelectorAll('.vekt-glass-row')) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    const cs = getComputedStyle(el);
    const kit = el.matches('button') && el.className.startsWith('vekt-glass-row flex w-full cursor-pointer items-center gap-3 px-4 text-left active:bg-white');
    const k = `${kit ? 'SheetRow' : el.tagName.toLowerCase()} h${Math.round(r.height)} pl${cs.paddingLeft} ${cs.fontSize}`;
    looks.set(k, (looks.get(k) ?? 0) + 1);
  }
  return [...looks].map(([k, n]) => `${k} x${n}`).join('; ') || 'no rows';
};

/** In the page: every switch-like checkbox and every segmented track. */
const controlCensus = () => {
  const sw = [...document.querySelectorAll('input[type="checkbox"]')].filter((i) => i.getBoundingClientRect().width > 0 || i.closest('label')?.getBoundingClientRect().width).map((i) => {
    const r = (i.getBoundingClientRect().width ? i : i.closest('label')).getBoundingClientRect();
    return `${i.getAttribute('aria-label') ?? i.closest('label')?.innerText.split('\n')[0] ?? '?'} role=${i.getAttribute('role') ?? '-'} ${Math.round(i.getBoundingClientRect().width)}x${Math.round(i.getBoundingClientRect().height)} look=${i.className.includes('appearance-none') ? 'switch' : i.className.includes('rounded-full') ? 'circle' : 'native'}`;
  });
  const seg = [...document.querySelectorAll('[role="group"]')].filter((g) => g.querySelector(':scope > button[aria-pressed]')).map((g) => `${g.getAttribute('aria-label') ?? '?'}: track ${g.classList.contains('vekt-glass') ? 'glass' : g.className.slice(0, 30)}`);
  return `switches/checks [${sw.join(' | ')}] segmented [${seg.join(' | ')}]`;
};

/** In the page: colour of an element's text and of its icon. */
const inkOf = (text) => {
  const el = [...document.querySelectorAll('[data-sheet="setter"] button, main button')].find((b) => b.textContent.trim().startsWith(text));
  if (!el) return `${text}: not found`;
  const span = [...el.querySelectorAll('span')].find((s) => s.textContent.trim() === text) ?? el;
  const svg = el.querySelector('svg');
  return `${text}: text ${getComputedStyle(span).color}${svg ? `, icon ${getComputedStyle(svg).color}` : ''}`;
};

/** In the page: how a control is drawn (glass or not, its fill, any underline). */
const lookOf = (sel) => {
  const el = document.querySelector(sel);
  if (!el) return `${sel}: not found`;
  const cs = getComputedStyle(el);
  return `"${(el.textContent ?? '').trim().slice(0, 24)}" glass=${el.classList.contains('vekt-glass')} bg=${cs.backgroundColor} underline=${cs.textDecorationLine.includes('underline')} h=${Math.round(el.getBoundingClientRect().height)}`;
};

/** Every table's fit (as w2-setter2-capture.mjs's tableScan, shortened). */
async function tables(page) {
  const out = [];
  for (const t of await page.locator('table').all()) {
    if (!(await t.isVisible())) continue;
    out.push(await t.evaluate(async (table) => {
      const wait = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      let sc = table.parentElement;
      while (sc && !/auto|scroll/.test(getComputedStyle(sc).overflowX)) sc = sc.parentElement;
      const pageWide = document.scrollingElement.scrollWidth > innerWidth + 1;
      const clipped = [...table.querySelectorAll('th, td')].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent.trim().slice(0, 20));
      let how = `no scroller, table ${Math.round(table.getBoundingClientRect().width)}px in ${innerWidth}`;
      if (sc) {
        const first = table.querySelector('tbody tr > *');
        const x0 = first.getBoundingClientRect().left;
        sc.scrollLeft = sc.scrollWidth;
        await wait();
        const moved = sc.scrollLeft;
        const x1 = first.getBoundingClientRect().left;
        sc.scrollLeft = 0;
        await wait();
        how = moved === 0 ? 'fits' : Math.abs(x1 - x0) < 1 ? `scrolls ${moved}px, first column stays` : `FIRST COLUMN MOVES`;
      }
      return `table "${table.closest('[aria-label]')?.getAttribute('aria-label') ?? ''}": ${pageWide ? 'PAGE WIDE, ' : ''}${how}, ${clipped.length ? `CLIPPED ${clipped.slice(0, 3).join('|')}` : 'nothing clipped'}`;
    }));
  }
  return out.join(' ; ') || 'no table';
}

const ev = (fn, arg) => async (p) => p.evaluate(fn, arg);
const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
// A rope wall, for the rope routes table: the Katy setter API answers as Silver Street's with Zone 8 made a rope wall.
const katy = async (page) => {
  await page.route('**/api/setter/me', (r) => json(r, { email: 'me@vekt.test', gyms: [{ slug: 'katy', name: 'Katy', role: 'admin' }, { slug: 'sst', name: 'Silver Street', role: 'admin' }] }));
  await page.route('**/api/setter/gyms/katy**', (r) => {
    const url = new URL(r.request().url());
    if (r.request().method() !== 'GET') return json(r, {});
    const path = url.pathname.replace(/^\/api\/setter/, '').replace('/gyms/katy', '/gyms/sst');
    let body = answer(path, url.searchParams);
    if (path === '/gyms/sst') body = { ...body, slug: 'katy', name: 'Katy' };
    if (path === '/gyms/sst/ropes') {
      const wall = answer(`/walls/${PINNED}`, url.searchParams);
      body = { ...body, walls: body.walls.map((w) => (w.id === PINNED ? { ...w, kind: 'rope', anchorStart: 1, anchorEnd: 8, places: null } : w)), climbs: Object.fromEntries(wall.current.climbs.map((c, i) => [c.id, { anchor: i + 1, leadOnly: i % 3 === 0 }])) };
    }
    return body == null ? r.fulfill({ status: 404, body: '{}' }) : json(r, body);
  });
};
// The board with room to act: my stretch's fourth climb back in the pool (an empty place), stretch 2 not given to anyone.
const boardFree = async (page) => {
  await page.route(`**/api/setter/gyms/sst/day/${TODAY}`, (r) => {
    if (r.request().method() !== 'GET') return json(r, {});
    const day = answer(`/gyms/sst/day/${TODAY}`, new URLSearchParams());
    day.walls = day.walls.map((w) => ({ ...w, structure: w.name }));
    day.walls = day.walls.map((w) => (w.id !== 'sst-w4505' ? w : { ...w, stretches: w.stretches.map((t) => (t.n === 1 ? { ...t, staffId: null } : t)), set: { ...w.set, climbs: w.set.climbs.map((c, i) => (i === 3 ? { ...c, claimedBy: null, stretch: null, pos: null } : c)) } }));
    return json(r, day);
  });
};
// The admin walls with the first wall never set (so it can be deleted); the mock's last wall is already retired.
const neverSet = async (page) => {
  await page.route('**/api/setter/gyms/sst/admin/walls', (r) => {
    if (r.request().method() !== 'GET') return json(r, {});
    const body = answer('/gyms/sst/admin/walls', new URLSearchParams());
    return json(r, { ...body, walls: body.walls.map((w, i) => (i === 0 ? { ...w, everSet: false, climbsUp: 0 } : w)) });
  });
};
/** In the page: Enter in the open sheet's first field, and what it sent. */
const enterSends = async (p) => {
  const sent = [];
  p.on('request', (q) => q.method() !== 'GET' && q.url().includes('/api/') && sent.push(`${q.method()} ${new URL(q.url()).pathname}`));
  await p.locator(`${SHEET} input`).first().click();
  await p.keyboard.press('End');
  await p.keyboard.type('a');
  await p.keyboard.press('Enter');
  await sleep(900);
  return `${await p.evaluate(closers)} | Enter in a field sent: ${sent.join(', ') || 'nothing'}`;
};
/** In the page: the wall labels on the setter map, by name, and the ones shown by their number. */
const mapLabels = () => {
  const els = [...document.querySelectorAll('[data-setter-label], g[data-label]')];
  const name = (e) => e.getAttribute('title') ?? e.querySelector('title')?.textContent ?? e.querySelector('span, text')?.textContent.trim();
  return { names: els.map(name), short: els.filter((e) => e.hasAttribute('data-short')).map((e) => `${name(e)} as "${e.querySelector('span, text')?.textContent.trim()}"`) };
};
// The entry climb made read only (stripped), for the entry sheet's footer.
const stripped = async (page) => {
  await page.route(`**/api/setter/climbs/${ENTRY_CLIMB}`, (r) => json(r, { ...answer(`/climbs/${ENTRY_CLIMB}`, new URLSearchParams()), stripped: true }));
};

/** name: { url, off?: map-first off, w?, h?, scheme?, setup?, act?, check?: page => Promise<string> } */
const PROBES = {
  // item 5: the wall cards' Edit and Planned links on the gym list
  'overview-cards': { url: '/setter/sst?view=list', act: async (p) => { await p.locator('main').first().evaluate((m) => m.scrollTo(0, 700)); await sleep(500); },
    check: async (p) => [await p.evaluate(lookOf, 'button[aria-label$=" settings"]'), await p.evaluate(lookOf, 'main a[aria-label^="Board for"]')].join(' ; ') },
  'overview-planned': { url: '/setter/sst?view=list', act: async (p) => { await p.locator('main a[aria-label^="Board for"]').first().scrollIntoViewIfNeeded({ timeout: T }); await p.locator('main').first().evaluate((m) => m.scrollBy(0, 160)); await sleep(500); },
    check: ev(() => { const a = document.querySelector('main a[aria-label^="Board for"]'); const cs = getComputedStyle(a); return `"${a.textContent.trim()}" glass=${a.classList.contains('vekt-glass')} underline=${cs.textDecorationLine.includes('underline')} h=${Math.round(a.getBoundingClientRect().height)} chevron=${Boolean(a.querySelector('svg'))}`; }) },
  'overview-edit': { url: '/setter/sst?view=list', act: click('button[aria-label$=" settings"]'), check: ev(closers) },
  // check 6 and item 10 on the maps
  'map-on': { url: '/setter/sst', act: () => sleep(1500), check: async (p) => { const l = await p.evaluate(mapLabels); return `labels ${l.names.length} (by number: ${l.short.join(', ') || 'none'}), old tab bar ${await p.evaluate(() => document.querySelectorAll('nav[aria-label="Main"], [data-tab], [data-log-anywhere]').length)}, setter tabs ${await p.evaluate(() => document.querySelectorAll('[data-setter-tab]').length)}`; } },
  'plan-walls': { url: `/setter/sst/plan?date=${TODAY}`, act: seq(click('[role="tab"]:has-text("Walls")'), () => sleep(1500)),
    check: async (p) => {
      const l = await p.evaluate(mapLabels);
      await click('[aria-label="Pick walls on"] button:has-text("List")')(p);
      const all = await p.$$eval('[aria-label="Pick walls"] label', (els) => els.map((e) => e.innerText.split('\n')[0].trim()));
      const missing = all.filter((n) => !l.names.includes(n));
      return `map labels ${l.names.length} of ${all.length} walls; by number: ${l.short.join(', ') || 'none'}; missing: ${missing.join(', ')}`;
    } },
  'plan-walls-off': { url: `/setter/sst/plan?date=${TODAY}`, off: true, act: seq(click('[role="tab"]:has-text("Walls")'), () => sleep(1500)),
    check: async (p) => { const l = await p.evaluate(mapLabels); return `switch off: map labels ${l.names.length}; by number: ${l.short.join(', ') || 'none'}`; } },
  'plan-day': { url: `/setter/sst/plan?date=${TODAY}`, act: click('details summary'), check: ev(() => [...document.querySelectorAll('[aria-label="Warnings"] button')].slice(0, 2).map((b) => b.innerText.slice(0, 70)).join(' | ') || 'no warnings') },
  // item 8
  'wall-turn': { url: `/setter/sst/wall/${PINNED}`, check: ev((turn) => ['Turn the wall left', 'Turn the wall right'].map((l) => {
    const d = document.querySelector(`[aria-label="${l}"] svg path`)?.getAttribute('d');
    return `${l}: ${d === turn.anticlockwise ? 'anticlockwise' : d === turn.clockwise ? 'clockwise' : `other (${(d ?? 'none').slice(0, 20)})`}`;
  }).join(', '), TURN) },
  // item 3, item 1 inside the wall page's sheets
  'wall-filter': { url: `/setter/sst/wall/${PINNED}`, act: click('[aria-label^="Filter:"]'), check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)}` },
  'wall-more': { url: `/setter/sst/wall/${PINNED}`, act: click('[aria-label="More"]'), check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)} | ${await p.evaluate(inkOf, 'Delete this set')}` },
  'card-menu': { url: `/setter/sst/wall/${PINNED}`, act: click('[aria-label^="More for "]'), check: async (p) => `${await p.evaluate(closers)} | ${await p.evaluate(inkOf, 'Delete this climb')}` },
  'status-sheet': { url: ENTRY, act: click('[aria-label^="Status:"]'), check: ev(closers) },
  'set-notes': { url: `/setter/sst/wall/${PINNED}`, act: click('[aria-label="Add notes"], [aria-label^="Notes:"]'), check: ev(closers) },
  'select-tag': { url: `/setter/sst/wall/${PINNED}`, act: seq(click('[aria-label="Select climbs"]'), click('[data-climb-card] input[type="checkbox"]'), click('[role="toolbar"] button:has-text("Tag")')), check: async (p) => `${await p.evaluate(closers)} | ${await p.evaluate(controlCensus)}` },
  'select-edit': { url: `/setter/sst/wall/${PINNED}`, act: seq(click('[aria-label="Select climbs"]'), click('[data-climb-card] input[type="checkbox"]'), click('button:has-text("Edit picked")')), check: ev(closers) },
  'delete-set': { url: `/setter/sst/wall/${PINNED}`, act: seq(click('[aria-label="More"]'), click(`${SHEET} button:has-text("Delete this set")`)), check: ev(closers) },
  // the entry sheet, editable and read only
  entry: { url: ENTRY, act: click(`[data-climb-card="${ENTRY_SLOT}"] button`), check: async (p) => `${await p.evaluate(closers)} | ${await p.evaluate(controlCensus)}` },
  'entry-readonly': { url: `/lab/preview/setter-b?s=entry&c=${ENTRY_CLIMB}`, setup: stripped, act: () => sleep(800), check: ev(closers) },
  'climb-page': { url: `/setter/sst/climb/${ENTRY_CLIMB}`, check: ev(controlCensus) },
  // item 2
  'add-climb': { url: ENTRY, act: click('[aria-label="Add one climb"]'), check: async (p) => `${await p.evaluate(closers)} | colour circles glass ${await p.$$eval('[role="group"][aria-label="Colour"] button', (b) => `${b.filter((x) => x.classList.contains('vekt-glass')).length}/${b.length}`)}` },
  // the board and its sheets
  'board-pool': { url: `/setter/sst/day/${TODAY}`, setup: boardFree, act: click('[aria-label^="Place a slot in place"]'),
    check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)} | glyph ✓ in sheet: ${await p.evaluate(() => ([...document.querySelectorAll('[data-sheet="setter"]')].at(-1)?.innerText ?? '').includes('✓'))} | first row: ${await p.evaluate(() => document.querySelector('[data-sheet="setter"] .vekt-glass-row')?.innerText.replace(/\s+/g, ' '))}` },
  'board-pool-pick': { url: `/setter/sst/day/${TODAY}`, setup: boardFree, act: seq(click('[aria-label^="Place a slot in place"]'), click(`${SHEET} .vekt-glass-row:not([disabled])`)),
    check: async (p) => `${await p.evaluate(closers)} | ${await p.evaluate(() => { const b = [...document.querySelectorAll('[data-sheet="setter"] button')].find((x) => x.textContent.includes('Back to the pool')); if (!b) return 'Back to the pool: not found'; const cs = getComputedStyle(b); return `Back to the pool: glass=${b.classList.contains('vekt-glass')} underline=${cs.textDecorationLine.includes('underline')} h=${Math.round(b.getBoundingClientRect().height)} icon=${Boolean(b.querySelector('svg'))}`; })}` },
  'board-assign': { url: `/setter/sst/day/${TODAY}`, setup: boardFree, act: click('button:has-text("Assign…")'), check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)} | ${await p.evaluate(() => [...document.querySelectorAll('[data-sheet="setter"] .vekt-glass-row')].map((r) => r.innerText.replace(/\s+/g, ' ')).join(' / '))}` },
  'board-publish': { url: `/setter/sst/day/${TODAY}`, act: click('button:has-text("Publish day")'), check: ev(closers) },
  swap: { url: `/lab/preview/setter-b?s=swap&c=cl-sst-w4505-new-0&d=${TODAY}`, act: seq(() => sleep(800), click(`${SHEET} .vekt-glass-row`)), check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)} | picked: ${await p.evaluate(() => document.querySelector('[data-sheet="setter"] .vekt-glass-row[aria-pressed="true"]')?.innerText.replace(/\s+/g, ' ') ?? 'none')}` },
  // live
  'tasks-edit': { url: '/setter/sst/tasks', act: click('button:has-text("Strip Zone 17")'), check: ev(closers) },
  notices: { url: '/setter/sst/tasks', act: click('button[aria-label^="Notices"]'), check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)}` },
  'push-settings': { url: '/setter/sst/tasks', act: seq(click('button[aria-label^="Notices"]'), click(`${SHEET} button:has-text("Push settings")`)), check: async (p) => `${await p.evaluate(closers)} | ${await p.evaluate(controlCensus)}` },
  calendar: { url: '/setter/sst/calendar', check: ev(controlCensus) },
  'assignment-date': { url: `/setter/sst/assignment?date=${TODAY}`, act: click('main button[aria-haspopup="dialog"]'), check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)}` },
  // admin
  'walls-actions': { url: '/setter/sst/walls', act: click('button[aria-label$=": actions"]'), check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)} | ${await p.evaluate(controlCensus)}` },
  'walls-rename': { url: '/setter/sst/walls', act: seq(click('button[aria-label$=": actions"]'), click(`${SHEET} button:has-text("Rename")`)), check: ev(closers) },
  'walls-live-set': { url: '/setter/sst/walls', act: seq(click('button[aria-label$=": actions"]'), click(`${SHEET} button:has-text("Change live set")`)), check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)}` },
  'walls-bring-back': { url: '/setter/sst/walls', act: async (p) => { await p.locator('button[aria-label$=": actions"]').last().click({ timeout: T }); await sleep(700); },
    check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)} | ${await p.evaluate(inkOf, 'Bring back')}` },
  'walls-delete': { url: '/setter/sst/walls', setup: neverSet, act: click('button[aria-label$=": actions"]'),
    check: async (p) => `${await p.evaluate(closers)} | rows: ${await p.evaluate(rowCensus, SHEET)} | ${await p.evaluate(inkOf, 'Delete')} | ${await p.evaluate(inkOf, 'Retire')}` },
  'colours-edit': { url: '/setter/sst/colors', act: click('button[aria-label^="Edit "]'), check: ev(closers) },
  'tags-edit': { url: '/setter/sst/tags', act: click('button[aria-label^="Edit "]'), check: ev(closers) },
  'targets-wall': { url: '/setter/sst/targets', act: click('button[aria-label^="Edit "]'), check: ev(closers) },
  // item 6
  'users-remove': { url: '/setter/sst/users', act: seq(click('button[aria-label="Edit Juliana"]'), click(`${SHEET} button:has-text("Remove")`)), check: async (p) => `${await p.evaluate(closers)} | confirm: ${await p.evaluate(() => [...document.querySelectorAll('[data-sheet="setter"] [role="alert"] button')].map((b) => b.textContent.trim()).join('/'))}` },
  'contacts-enter': { url: '/setter/sst/contacts', act: click('[data-row^="contact-"]'),
    check: async (p) => {
      const sent = [];
      p.on('request', (q) => q.method() !== 'GET' && q.url().includes('/api/') && sent.push(`${q.method()} ${new URL(q.url()).pathname}`));
      const field = p.locator(`${SHEET} input`).first();
      await field.click();
      await p.keyboard.press('End');
      await p.keyboard.type('a');
      await p.keyboard.press('Enter');
      await sleep(900);
      return `${await p.evaluate(closers)} | Enter in a field sent: ${sent.join(', ') || 'nothing'}`;
    } },
  'contacts-add': { url: '/setter/sst/contacts', act: click('[data-row="add-contact"]'), check: ev(closers) },
  'auto-reports-enter': { url: '/setter/sst/auto-reports', act: click('[data-row^="auto-report-"]'), check: enterSends },
  'auto-reports-edit': { url: '/setter/sst/auto-reports', act: click('[data-row^="auto-report-"]'), check: ev(closers) },
  'gym-menu-edit': { url: '/setter/sst/gym-menu', act: seq(click('[data-row^="menu-item-"]'), async (p) => { const f = p.locator(`${SHEET} input`).first(); await f.click(); await p.keyboard.press('End'); await p.keyboard.type('!'); await sleep(300); }, click(`${SHEET} [data-control="close"]`), () => sleep(600)),
    check: ev(() => { const s = [...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'Save'); return `after an edit in the sheet and Close: page Save ${s ? (s.disabled ? 'disabled' : 'enabled') : 'missing'}, row now "${document.querySelector('[data-row^="menu-item-"]')?.innerText.split('\n')[0]}"`; }) },
  // item 7
  'reports-climbs': { url: '/setter/sst/reports?tab=climbs', check: tables },
  'reports-by-wall': { url: '/setter/sst/reports?tab=climbs', act: click('[role="group"][aria-label="Show"] button:has-text("By wall")'), check: tables },
  'reports-by-setter': { url: '/setter/sst/reports?tab=climbs', act: click('[role="group"][aria-label="Show"] button:has-text("By setter")'), check: tables },
  'reports-feedback': { url: '/setter/sst/reports?tab=feedback', check: tables },
  'reports-engagement': { url: '/setter/sst/reports?tab=engagement', check: tables },
  'rope-table': { url: `/setter/katy/wall/${PINNED}`, setup: katy, act: async (p) => { await p.locator('[aria-label="Routes by anchor"]').first().scrollIntoViewIfNeeded({ timeout: T }); await sleep(500); }, check: tables },
  // item 9
  'desktop-1280': { url: '/setter/sst/colors', w: 1280, h: 800, act: click('button[aria-label^="Edit "]'), check: ev(() => {
    const rail = document.querySelector('[data-setter-rail]')?.getBoundingClientRect();
    const sheet = [...document.querySelectorAll('[data-sheet="setter"]')].at(-1)?.getBoundingClientRect();
    const hit = document.elementFromPoint(rail.left + rail.width / 2, rail.top + 200);
    return `rail right ${Math.round(rail.right)}, sheet left ${Math.round(sheet.left)}, a tap on the rail lands on ${hit?.matches('[data-sheet-scrim]') ? 'the dim layer' : hit?.tagName}`;
  }) },
  'desktop-1024': { url: '/setter/sst/colors', w: 1024, h: 768, act: click('button[aria-label^="Edit "]'), check: ev(() => {
    const rail = document.querySelector('[data-setter-rail]')?.getBoundingClientRect();
    const sheet = [...document.querySelectorAll('[data-sheet="setter"]')].at(-1)?.getBoundingClientRect();
    return rail ? `rail right ${Math.round(rail.right)}, sheet left ${Math.round(sheet.left)}` : 'no rail at 1024';
  }) },
  // checks 3, 5, 6, 7
  fonts: { url: '/setter/sst/colors', check: ev(() => ['main h1', 'main .vekt-glass-row', 'body'].map((s) => { const el = document.querySelector(s); if (!el) return `${s}: none`; const cs = getComputedStyle(el); return `${s}: ${cs.fontFamily.split(',')[0]} ${cs.fontWeight}`; }).join(' ; ')) },
  'light-scheme': { url: '/setter/sst/colors', scheme: 'light', check: ev(() => `body bg ${getComputedStyle(document.body).backgroundColor}, main bg ${getComputedStyle(document.querySelector('main')).backgroundColor}, h1 ${getComputedStyle(document.querySelector('main h1')).color}`) },
  'climber-off': { url: '/?mapfirst=0', off: true, act: () => sleep(1500), check: ev(() => `map ${document.querySelectorAll('[data-wall-id], [data-zone-edge]').length} wall marks, tab bar ${document.querySelectorAll('nav[aria-label="Main"]').length}`) },
  // check 1: the approved mock-up's sheet and menu, for the side by side
  'r9-you': { url: '/lab/halftone-map?v=r9&s=you', act: seq(() => sleep(1500), click('[data-control="you"]'), () => sleep(1500)) },
};

const want = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  for (const [name, s] of Object.entries(PROBES)) {
    if (want.length && !want.includes(name)) continue;
    const ctx = await b.newContext({ viewport: { width: s.w ?? 390, height: s.h ?? 844 }, deviceScaleFactor: (s.w ?? 390) > 600 ? 1 : 2, colorScheme: s.scheme ?? 'dark' });
    ctx.setDefaultTimeout(T);
    const page = await ctx.newPage();
    const errors = [];
    const missed = [];
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 160)));
    page.on('pageerror', (e) => errors.push(`pageerror ${String(e).slice(0, 160)}`));
    await page.addInitScript((off) => {
      localStorage.setItem('vekt.gym', 'sst');
      localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
      if (off) localStorage.removeItem('vekt.mapfirst');
      else localStorage.setItem('vekt.mapfirst', '1');
    }, Boolean(s.off));
    await installSetterApi(page, missed);
    if (s.setup) await s.setup(page);
    await page.goto(`http://127.0.0.1:${PORT}${s.url}`);
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await sleep(700);
    if (s.act) await s.act(page).catch((e) => errors.push(`act failed: ${String(e).split('\n')[0].slice(0, 140)}`));
    await sleep(400);
    const said = s.check ? await s.check(page).catch((e) => `check threw ${String(e).split('\n')[0].slice(0, 140)}`) : '';
    await page.screenshot({ path: `${OUT}/${PREFIX}${name}.jpg`, type: 'jpeg', quality: 80 });
    const parts = [name, said, missed.length ? `not mocked: ${[...new Set(missed)].slice(0, 4).join(' ')}` : '', errors.length ? `errors: ${errors.slice(0, 3).join(' / ')}` : ''].filter(Boolean);
    console.log(parts.join(' | '));
    await ctx.close();
  }
} finally {
  await b.close();
}
