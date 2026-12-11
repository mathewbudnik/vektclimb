// Track C: feedback, engagement, the report additions and the CSV exports. Counts only: no climber id or name anywhere.
import { beforeEach, describe, expect, it } from 'vitest';
import { EngagementSchema, SetterFeedbackSchema, SetterReportClimbsPlusSchema, SetterReportSettersPlusSchema, csvCell, filterClimbs, sortClimbs } from '@vekt/shared';
import { noonOn } from '../src/setter/day';
import { lastMonths } from '../src/setter/reports';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const API = '/api/setter/gyms/sst';
const DAY_MS = 86_400_000;
const ZONE = 'America/Chicago';
let f: SetterFixture;
let cookie: string;
let seq = 0;

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const get = (path: string, as = cookie) => f.call('GET', `${API}/${path}`, undefined, as);
const json = async (path: string, as = cookie) => (await get(path, as)).json();

const staff = (id: string, name: string, email = `${id}@x.test`) =>
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(id, 'sst', email, name, 'setter');
const color = (id: string, name: string, hex: string) => f.db.prepare('insert into setter_colors (id, gym_id, name, hex, sort) values (?, ?, ?, ?, 0)').run(id, 'sst', name, hex);
const setterSet = (id: string, day: string, wall = 'w1', status = 'current', live: string | null = null, deleted = false) =>
  f.db
    .prepare('insert into setter_sets (id, gym_id, wall_id, name, set_date, status, live_set_id, created_at, deleted_at) values (?, ?, ?, ?, ?, ?, ?, 0, ?)')
    .run(id, 'sst', wall, id, noonOn(day, ZONE), status, live, deleted ? 1 : null);
type SC = { set: string; grade?: number | null; setters?: string[]; tags?: string[]; color?: string | null; live?: string | null; wall?: string; stripped?: number | null; status?: number; dateSet?: number | null };
const setterClimb = (o: SC) => {
  const id = `sc${++seq}`;
  f.db
    .prepare(
      `insert into setter_climbs (id, set_id, wall_id, color_id, grade, status, setter_ids_json, tags_json, live_climb_id, stripped_at, date_set, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    )
    .run(id, o.set, o.wall ?? 'w1', o.color ?? null, o.grade === undefined ? 3 : o.grade, o.status ?? 5, JSON.stringify(o.setters ?? []), JSON.stringify(o.tags ?? []), o.live ?? null, o.stripped ?? null, o.dateSet ?? null, seq);
  return id;
};
const liveSet = (id: string, wall = 'w1') => f.db.prepare('insert into sets (id, wall_id, status, started_at) values (?, ?, ?, ?)').run(id, wall, 'turf', Date.now() - 10 * DAY_MS);
const liveClimb = (id: string, set: string, grade = 3, consensus: number | null = null, tags: string[] = []) =>
  f.db
    .prepare(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, set_at, style_tags_json, is_feature, consensus_grade) values (?, ?, ?, 0, 0, 'V', ?, '#ff0000', ?, ?, 0, ?)`)
    .run(id, set, ++seq, grade, Date.now() - 10 * DAY_MS, JSON.stringify(tags), consensus);
const player = (id: string, name = `Climber ${id}`) => f.db.prepare('insert into players (id, display_name, birth_year) values (?, ?, 1990)').run(id, name);
const send = (user: string, climb: string, at = Date.now() - DAY_MS, set = 'ls1', wall = 'w1') => {
  const id = `a${++seq}`;
  f.db
    .prepare(
      `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
       values (?, ?, ?, ?, ?, ?, 'sst', 'vekt', 'CORE', ?, ?, 'verified', 1)`,
    )
    .run(id, `c${id}`, user, climb, set, wall, at, at);
  return id;
};
const tries = (user: string, climb: string, day: string, n: number) =>
  f.db.prepare(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values (?, ?, 'sst', ?, ?, 1)`).run(user, climb, day, n);
const scout = (user: string, climb: string, ascent: string, offset: number, styles: string[] = []) =>
  f.db.prepare('insert into climb_scouts (id, climb_id, user_id, ascent_id, grade_offset, styles_json, at) values (?, ?, ?, ?, ?, ?, 1)').run(`s${++seq}`, climb, user, ascent, offset, JSON.stringify(styles));
const tag = (user: string, climb: string, terrain: string | null, hold: string | null) =>
  f.db.prepare('insert into climb_tags (user_id, climb_id, terrain, hold, movement, at) values (?, ?, ?, ?, null, 1)').run(user, climb, terrain, hold);
const react = (user: string, ascent: string, kind: string) =>
  f.db.prepare(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values (?, ?, 'ascent', ?, ?, 1)`).run(`r${++seq}`, user, ascent, kind);
const visit = (user: string, day: string) => f.db.prepare('insert into visits (user_id, gym_id, local_day, first_seen, last_seen) values (?, ?, ?, 1, 1)').run(user, 'sst', day);

/** Two live climbs on w1: L1 set by Ana (graded harder by climbers), L2 set by Bo. Three climbers. */
function seedGym() {
  staff('ana', 'Ana');
  staff('bo', 'Bo');
  color('red', 'Red', '#e11d48');
  liveSet('ls1');
  liveClimb('L1', 'ls1', 3, 4, ['terrain-overhang']);
  liveClimb('L2', 'ls1', 5);
  liveClimb('L3', 'ls1', 2);
  setterSet('ss1', shift(today(), -10), 'w1', 'current', 'ls1');
  const sc1 = setterClimb({ set: 'ss1', setters: ['ana'], color: 'red', live: 'L1', tags: ['terrain-overhang'] });
  setterClimb({ set: 'ss1', setters: ['bo'], color: 'red', live: 'L2', grade: 5 });
  for (const p of ['p1', 'p2', 'p3']) player(p);
  const a1 = send('p1', 'L1');
  const a2 = send('p2', 'L1');
  scout('p1', 'L1', a1, 1, ['holds-crimp']);
  scout('p2', 'L1', a2, 1);
  tag('p1', 'L1', 'terrain-slab', 'holds-crimp');
  tag('p3', 'L1', null, 'holds-crimp');
  react('p3', a1, 'BURL');
  react('p2', a1, 'SEND');
  tries('p3', 'L1', today(), 4);
  return { sc1 };
}

beforeEach(async () => {
  f = setterFixture();
  seq = 0;
  cookie = (await owner(f)).cookie;
});

describe('feedback', () => {
  it('shows a climb climbers graded harder than set, with their styles, votes and reactions', async () => {
    const { sc1 } = seedGym();
    const r = SetterFeedbackSchema.parse(await json('feedback'));
    const l1 = r.climbs.find((c) => c.id === 'L1')!;
    expect(l1).toMatchObject({
      setterClimbId: sc1,
      grade: 3,
      consensus: 4,
      votes: { harder: 2, asSet: 0, easier: 0 },
      sends: 2,
      tries: 4,
      setterTags: ['terrain-overhang'],
      setters: ['Ana'],
      colorName: 'Red',
    });
    // p1 tagged and scouted crimp: counted once; p3 tagged it too.
    expect(l1.climberStyles).toEqual({ 'holds-crimp': 2, 'terrain-slab': 1 });
    expect(l1.reactions).toEqual({ BURL: 1, SEND: 1 });
    expect(r.climbs.map((c) => c.id)).toEqual(['L1', 'L2', 'L3']);
  });

  it('"Mine" keeps the signed-in setter\'s climbs, enforced on the server', async () => {
    seedGym();
    const ana = await f.signIn('AnaUser');
    f.db.prepare('update setter_staff set email = ? where id = ?').run(ana.email.toLowerCase(), 'ana');
    const all = SetterFeedbackSchema.parse(await json('feedback', ana.cookie));
    expect(all.climbs.filter((c) => c.mine).map((c) => c.id)).toEqual(['L1']);
    const mine = SetterFeedbackSchema.parse(await json('feedback?mine=1', ana.cookie));
    expect(mine.climbs.map((c) => c.id)).toEqual(['L1']);
  });
});

describe('engagement', () => {
  it('counts the last 12 months: active climbers, check-ins, sends, tries, sends by grade, untried live climbs', async () => {
    seedGym();
    visit('p1', today());
    visit('p9', today());
    player('p9');
    const r = EngagementSchema.parse(await json('reports/engagement'));
    expect(r.months).toHaveLength(12);
    expect(r.months[11]!.month).toBe(today().slice(0, 7));
    const total = r.months.reduce((a, m) => ({ sends: a.sends + m.sends, tries: a.tries + m.tries, visits: a.visits + m.visits }), { sends: 0, tries: 0, visits: 0 });
    expect(total).toEqual({ sends: 2, tries: 4, visits: 2 });
    expect(r.activeClimbers).toBe(4); // p1, p2 (sends), p3 (tries), p9 (check-in)
    expect(r.sendsByGrade).toEqual({ '3': 2 });
    expect(r.liveClimbs).toBe(3);
    expect(r.untriedLive).toBe(2); // L2 and L3
  });

  it('counts a send logged with the game off', async () => {
    seedGym();
    const at = Date.now() - DAY_MS;
    f.db
      .prepare(
        `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
         values ('go1', 'cgo1', 'p3', 'L2', 'ls1', 'w1', 'sst', 'vekt', 'CORE', ?, ?, 'verified', 0, 'game_off')`,
      )
      .run(at, at);
    const r = EngagementSchema.parse(await json('reports/engagement'));
    expect(r.months.reduce((a, m) => a + m.sends, 0)).toBe(3);
    expect(r.sendsByGrade).toEqual({ '3': 2, '5': 1 });
  });

  it('lists 12 months ending with this one, across a year end', () => {
    expect(lastMonths('2026-02-14')).toEqual(['2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  });
});

describe('report additions', () => {
  it('the Setters report gains walls set, climbs per set and the most-set colour', async () => {
    staff('ana', 'Ana');
    color('red', 'Red', '#e11d48');
    color('blue', 'Blue', '#2563eb');
    setterSet('s1', shift(today(), -2), 'w1', 'past');
    setterSet('s2', shift(today(), -2), 'w2', 'past');
    setterSet('s3', shift(today(), -2), 'w2', 'past', null, true); // deleted: never counts
    setterClimb({ set: 's1', setters: ['ana'], color: 'red' });
    setterClimb({ set: 's1', setters: ['ana'], color: 'blue', wall: 'w1' });
    setterClimb({ set: 's2', setters: ['ana'], color: 'red', wall: 'w2' });
    setterClimb({ set: 's3', setters: ['ana'], color: 'blue', wall: 'w2' });
    const r = SetterReportSettersPlusSchema.parse(await json('reports/setters'));
    expect(r.total).toBe(3);
    expect(r.setters[0]).toMatchObject({ climbs: 3, sets: 2, walls: 2, perSet: 1.5, topColor: { name: 'Red', hex: '#e11d48', count: 2 } });
  });

  it('a Climbs row carries its setter climb for the editor link, and climbs of a deleted set leave the report', async () => {
    const { sc1 } = seedGym();
    const r = SetterReportClimbsPlusSchema.parse(await json('reports/climbs'));
    expect(r.climbs.find((c) => c.id === 'L1')).toMatchObject({ setterClimbId: sc1, setterIds: ['ana'] });
    expect(r.climbs.find((c) => c.id === 'L3')?.setterClimbId).toBeNull();
    f.db.exec("update setter_sets set deleted_at = 1 where id = 'ss1'");
    expect((await json('reports/climbs')).climbs).toEqual([]);
  });
});

const parseCsv = (text: string) => text.trimEnd().split('\r\n');

describe('exports', () => {
  it('setting data: one header row and one row per climb set in the range, sent as a file', async () => {
    staff('ana', 'Ana');
    color('red', 'Red', '#e11d48');
    const d = shift(today(), -3);
    setterSet('s1', d, 'w1', 'past');
    setterSet('s2', shift(today(), -40), 'w2', 'past');
    setterSet('p', d, 'w2', 'pending');
    const league = ((await (await f.call('POST', `${API}/tags`, { name: 'League Boulder', type: 'general', color: '#aa2200', icon: 'star' }, cookie)).json()) as { key: string; name: string }[]).find((t) => t.name === 'League Boulder')!;
    setterClimb({ set: 's1', setters: ['ana'], color: 'red', grade: 4, tags: ['holds-crimp', 'terrain-slab', league.key, '252'], stripped: Date.now() });
    setterClimb({ set: 's1', setters: [], grade: null, status: 1 });
    setterClimb({ set: 's2', setters: ['ana'], wall: 'w2' }); // outside the range
    setterClimb({ set: 'p', setters: ['ana'], wall: 'w2' }); // planned, not set
    const res = await get(`export/setting.csv?from=${shift(today(), -7)}&to=${today()}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="sst-setting-.+\.csv"$/);
    const lines = parseCsv(await res.text());
    expect(lines[0]).toBe('Wall,Colour,Grade,Setters,Style,Date set,Date stripped,Status');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(`The Arch,Red,V4,Ana,Crimp; Slab; League Boulder; Plastic tag 252,${d},${today()},Complete`);
    expect(lines[2]).toBe(`The Arch,,V?,,,${d},,Not set`);
  });

  it('refuses a missing or backwards range', async () => {
    expect((await get('export/setting.csv')).status).toBe(400);
    expect((await get(`export/setting.csv?from=${today()}&to=${shift(today(), -1)}`)).status).toBe(400);
  });

  it('the Climbs CSV has the rows the tab shows for the same filter and sort', async () => {
    seedGym();
    const report = SetterReportClimbsPlusSchema.parse(await json('reports/climbs'));
    const shown = sortClimbs(filterClimbs(report.climbs, 'untried'), 'grade', 'desc');
    const lines = parseCsv(await (await get('export/climbs.csv?filter=untried&sort=grade&dir=desc')).text());
    expect(lines).toHaveLength(shown.length + 1);
    expect(lines.slice(1).map((l) => l.split(',')[2])).toEqual(shown.map((c) => `V${c.grade}`));
  });

  it('every report tab exports, and an unknown one is 404', async () => {
    seedGym();
    for (const tab of ['setters', 'spread', 'climbs', 'feedback', 'engagement']) {
      const res = await get(`export/${tab}.csv`);
      expect(res.status, tab).toBe(200);
      expect(res.headers.get('content-disposition'), tab).toContain(`sst-${tab}`);
    }
    expect((await get('export/nope.csv')).status).toBe(404);
  });

  it('names tags in the setters, spread and feedback CSVs, not their stored keys (audit S4)', async () => {
    seedGym();
    const setters = await (await get('export/setters.csv')).text();
    expect(setters).toContain('Overhang 1');
    expect(setters).not.toContain('terrain-overhang');
    const spread = await (await get('export/spread.csv')).text();
    expect(spread).toContain('Style,Overhang,1');
    const feedback = await (await get('export/feedback.csv')).text();
    expect(feedback).toContain('Overhang');
    expect(feedback).not.toMatch(/terrain-|holds-/);
  });

  it('Spread and Feedback count the gym’s own tags from the setter climb, as Setters does (final review #2)', async () => {
    const { sc1 } = seedGym();
    const league = ((await (await f.call('POST', `${API}/tags`, { name: 'League Boulder', type: 'general', color: '#aa2200', icon: 'star' }, cookie)).json()) as { key: string; name: string }[]).find((t) => t.name === 'League Boulder')!;
    // The climber map holds only the skills; the setter climb holds the gym tag too.
    f.db.prepare('update setter_climbs set tags_json = ? where id = ?').run(JSON.stringify(['terrain-overhang', league.key]), sc1);
    const spread = await json('reports/spread');
    expect(spread.styles).toMatchObject({ 'terrain-overhang': 1, [league.key]: 1 });
    const l1 = (await json('feedback')).climbs.find((c: { id: string }) => c.id === 'L1');
    expect(l1.setterTags).toEqual(['terrain-overhang', league.key]);
    expect(await (await get('export/spread.csv')).text()).toContain('Style,League Boulder,1');
    expect(await (await get('export/feedback.csv')).text()).toContain('League Boulder');
  });

  it('a climb with no setter climb (a gym still on Plastic) keeps its own styles in Spread and Feedback', async () => {
    seedGym();
    const spread = await json('reports/spread');
    // L1 is linked (setter climb: terrain-overhang); L3 has no setter climb and no styles of its own.
    expect(spread.styles).toEqual({ 'terrain-overhang': 1 });
    liveClimb('L4', 'ls1', 3, null, ['holds-jug']);
    expect((await json('reports/spread')).styles).toMatchObject({ 'holds-jug': 1 });
    expect((await json('feedback')).climbs.find((c: { id: string }) => c.id === 'L4').setterTags).toEqual(['holds-jug']);
  });

  it('needs staff', async () => {
    const stranger = await f.signIn('Stranger');
    expect((await get('export/climbs.csv', stranger.cookie)).status).toBe(403);
    expect((await get('feedback', stranger.cookie)).status).toBe(403);
    expect((await f.call('GET', `${API}/reports/engagement`)).status).toBe(401);
  });

  it('makes a cell that looks like a formula inert and quotes commas, quotes and new lines', () => {
    expect(['=SUM(A1)', '+1', '-2', '@x', 'a,b', 'say "hi"', 'two\nlines', 4, null].map(csvCell)).toEqual([
      "'=SUM(A1)",
      "'+1",
      "'-2",
      "'@x",
      '"a,b"',
      '"say ""hi"""',
      '"two\nlines"',
      '4',
      '',
    ]);
  });
});

describe('privacy', () => {
  it('no climber id or name appears in any track C answer or file', async () => {
    seedGym();
    const answers = await Promise.all(
      ['feedback', 'feedback?mine=1', 'reports/engagement', 'reports/climbs', 'reports/setters', 'reports/spread', 'climber-view', 'export/climbs.csv', 'export/feedback.csv', 'export/engagement.csv', 'export/setters.csv', 'export/spread.csv', `export/setting.csv?from=${shift(today(), -30)}&to=${today()}`].map(
        async (p) => [p, await (await get(p)).text()] as const,
      ),
    );
    for (const [path, text] of answers) expect(/\bp[1-3]\b|Climber p/.test(text), path).toBe(false);
  });
});
