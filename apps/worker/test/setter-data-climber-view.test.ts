// Track C: what climbers see. The two gym settings, the saved tag choice, and the climber map hiding grades on a new set.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClimberViewReadSchema, DEFAULT_TAG_SETTINGS, gradesHidden } from '@vekt/shared';
import { gymBySlug, loadGymPayload } from '../src/routes/gym';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = '/api/setter/gyms/sst';
const DAY_MS = 86_400_000;
// 2026-12-01 at 10:00 in Houston (16:00 UTC): the set goes up then.
const UP = Date.UTC(2026, 11, 1, 16, 0, 0);
let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});
afterEach(() => vi.useRealTimers());

const put = (path: string, body: unknown, as = cookie) => f.call('PUT', `${API}/${path}`, body, as);
const get = async (as = cookie) => (await f.call('GET', `${API}/climber-view`, undefined, as)).json();

describe('climber view settings', () => {
  it('reads as all off for a gym with no setter_gyms row, and an admin saves boulders, ropes and setter names', async () => {
    const r = await get();
    expect(ClimberViewReadSchema.parse(r)).toEqual({ view: { hideGradesDays: 0, hideGradesDaysRope: 0, hideSetters: false }, tags: DEFAULT_TAG_SETTINGS });
    const saved = await (await put('climber-view', { hideGradesDays: 7, hideGradesDaysRope: 14, hideSetters: true })).json();
    expect(saved.view).toEqual({ hideGradesDays: 7, hideGradesDaysRope: 14, hideSetters: true });
    expect(f.db.prepare('select hide_grades_days, hide_grades_days_rope, hide_setters from setter_gyms where gym_id = ?').get('sst')).toEqual({
      hide_grades_days: 7,
      hide_grades_days_rope: 14,
      hide_setters: 1,
    });
  });

  it('refuses a setter changing what climbers see, but lets them save the tag choice', async () => {
    const s = await f.signIn('Sam');
    f.addStaff(s.email, 'setter');
    expect((await put('climber-view', { hideGradesDays: 3, hideGradesDaysRope: 3, hideSetters: false }, s.cookie)).status).toBe(403);
    const tags = { ...DEFAULT_TAG_SETTINGS, fields: { ...DEFAULT_TAG_SETTINGS.fields, dateSet: true }, layout: 'small' };
    const res = await put('tag-settings', tags, s.cookie);
    expect(res.status).toBe(200);
    expect((await get(s.cookie)).tags).toEqual(tags);
  });

  it('refuses out-of-range values', async () => {
    expect((await put('climber-view', { hideGradesDays: -2, hideGradesDaysRope: 0, hideSetters: false })).status).toBe(400);
    expect((await put('climber-view', { hideGradesDays: 61, hideGradesDaysRope: 0, hideSetters: false })).status).toBe(400);
    expect((await put('climber-view', { hideGradesDays: 0, hideGradesDaysRope: -2, hideSetters: false })).status).toBe(400);
    expect((await put('climber-view', { hideGradesDays: 0, hideGradesDaysRope: 61, hideSetters: false })).status).toBe(400);
    expect((await put('tag-settings', { ...DEFAULT_TAG_SETTINGS, layout: 'huge' })).status).toBe(400);
  });

  it('never prints setter names while the gym hides them, whatever the saved tag choice says', async () => {
    await put('tag-settings', { ...DEFAULT_TAG_SETTINGS, fields: { ...DEFAULT_TAG_SETTINGS.fields, setters: true } });
    expect((await get()).tags.fields.setters).toBe(true);
    await put('climber-view', { hideGradesDays: 0, hideGradesDaysRope: 0, hideSetters: true });
    expect((await get()).tags.fields.setters).toBe(false);
  });
});

describe('the hidden window', () => {
  it('hides on days 0 to N-1 and shows from day N; -1 always; 0 never', () => {
    expect([0, 6, 7, 8].map((d) => gradesHidden(7, d))).toEqual([true, true, false, false]);
    expect(gradesHidden(-1, 400)).toBe(true);
    expect(gradesHidden(0, 0)).toBe(false);
  });
});

describe('the climber map with grades hidden', () => {
  const seedLiveSet = () => {
    f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]' where id in ('w1', 'w2')`);
    f.db.prepare('insert into sets (id, wall_id, status, started_at) values (?, ?, ?, ?)').run('new', 'w1', 'fresh', UP);
    f.db.prepare('insert into sets (id, wall_id, status, started_at) values (?, ?, ?, ?)').run('old', 'w2', 'turf', UP - 30 * DAY_MS);
    const climb = f.db.prepare(
      `insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature) values (?, ?, 0, 0, 0, ?, ?, '#ff0000', 0)`,
    );
    climb.run('c-new', 'new', 'V4', 4);
    climb.run('c-old', 'old', 'V2', 2);
  };
  const mapAt = async (now: number) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    const gym = await gymBySlug(f.env.DB, 'sst');
    const payload = await loadGymPayload(f.env.DB, gym!);
    vi.useRealTimers();
    return Object.fromEntries(payload.climbs.map((c) => [c.id, { grade: c.grade, gradeNumeric: c.gradeNumeric }]));
  };

  it('with "hide for 7 days", a set shows no grade on its first seven days and shows it on the eighth', async () => {
    seedLiveSet();
    await put('climber-view', { hideGradesDays: 7, hideGradesDaysRope: 7, hideSetters: false });
    const hidden = { grade: 'V?', gradeNumeric: null };
    // The day it went up, and late on day 7 (6 whole days later, 23:00 Houston).
    expect((await mapAt(UP + 60_000))['c-new']).toEqual(hidden);
    expect((await mapAt(Date.UTC(2026, 11, 8, 5, 0, 0)))['c-new']).toEqual(hidden);
    // Day 8 (7 whole days later), first thing in the morning in Houston.
    expect((await mapAt(Date.UTC(2026, 11, 8, 7, 0, 0)))['c-new']).toEqual({ grade: 'V4', gradeNumeric: 4 });
    // An older set on another wall is never touched.
    expect((await mapAt(UP + 60_000))['c-old']).toEqual({ grade: 'V2', gradeNumeric: 2 });
  });

  it('still gives staff the real grades to print, and nobody else', async () => {
    seedLiveSet();
    await put('climber-view', { hideGradesDays: -1, hideGradesDaysRope: -1, hideSetters: false });
    f.db.exec(`update climbs set grade_label = 'V?', grade_numeric = null where id = 'c-old'`);
    const res = await f.call('GET', `${API}/real-grades`, undefined, cookie);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(await res.json()).toEqual({ 'c-new': { label: 'V4', numeric: 4 }, 'c-old': null });
    const climber = await f.signIn('Cam');
    expect((await f.call('GET', `${API}/real-grades`, undefined, climber.cookie)).status).toBe(403);
  });

  it('"always" hides every set, and off shows every grade', async () => {
    seedLiveSet();
    await put('climber-view', { hideGradesDays: -1, hideGradesDaysRope: -1, hideSetters: false });
    const always = await mapAt(UP + 90 * DAY_MS);
    expect(always['c-old']).toEqual({ grade: 'V?', gradeNumeric: null });
    await put('climber-view', { hideGradesDays: 0, hideGradesDaysRope: 0, hideSetters: false });
    expect((await mapAt(UP + 60_000))['c-new']).toEqual({ grade: 'V4', gradeNumeric: 4 });
  });

  it('serves the map with grades when the gym has no setting', async () => {
    seedLiveSet();
    expect((await mapAt(UP + 60_000))['c-new']).toEqual({ grade: 'V4', gradeNumeric: 4 });
  });

  it('hides a new boulder and a new rope for their own number of days', async () => {
    seedLiveSet();
    f.db.exec(`update walls set kind = 'rope' where id = 'w2'`);
    f.db.prepare('update sets set status = ?, started_at = ? where id = ?').run('fresh', UP, 'old');
    await put('climber-view', { hideGradesDays: 7, hideGradesDaysRope: 3, hideSetters: false });
    // Day 4 (3 whole days later, noon in Houston): the rope's three days are over, the boulder's seven are not.
    const day4 = await mapAt(UP + 3 * DAY_MS + 2 * 3_600_000);
    expect(day4['c-new']).toEqual({ grade: 'V?', gradeNumeric: null });
    expect(day4['c-old']).toEqual({ grade: 'V2', gradeNumeric: 2 });
    // Swapped: now the rope is hidden and reads as an ungraded route, and the boulder shows.
    await put('climber-view', { hideGradesDays: 3, hideGradesDaysRope: 7, hideSetters: false });
    const swapped = await mapAt(UP + 3 * DAY_MS + 2 * 3_600_000);
    expect(swapped['c-new']).toEqual({ grade: 'V4', gradeNumeric: 4 });
    expect(swapped['c-old']).toEqual({ grade: '5.?', gradeNumeric: null });
  });

  it('takes a wall\'s kind from the setter app when it sets one', async () => {
    seedLiveSet();
    f.db.prepare('insert into setter_walls (wall_id, kind) values (?, ?)').run('w1', 'rope');
    await put('climber-view', { hideGradesDays: 0, hideGradesDaysRope: 7, hideSetters: false });
    expect((await mapAt(UP + 60_000))['c-new']).toEqual({ grade: '5.?', gradeNumeric: null });
  });
});

describe('migration 0057', () => {
  it('carries a gym\'s single hide-grade setting over to both boulders and ropes', () => {
    const dir = join(dirname(fileURLToPath(import.meta.url)), '../migrations');
    const files = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();
    const at = files.findIndex((n) => n.startsWith('0057_'));
    expect(at).toBeGreaterThan(0);
    const db = new DatabaseSync(':memory:');
    const run = (n: string) => db.exec(readFileSync(join(dir, n), 'utf8').replaceAll('--> statement-breakpoint', ''));
    files.slice(0, at).forEach(run);
    db.exec('PRAGMA foreign_keys = OFF'); // two bare setter_gyms rows, no gyms needed
    db.exec(`insert into setter_gyms (gym_id, hide_grades_days) values ('g1', 7), ('g2', -1)`);
    run(files[at]!);
    expect(db.prepare('select gym_id, hide_grades_days, hide_grades_days_rope from setter_gyms order by gym_id').all()).toEqual([
      { gym_id: 'g1', hide_grades_days: 7, hide_grades_days_rope: 7 },
      { gym_id: 'g2', hide_grades_days: -1, hide_grades_days_rope: -1 },
    ]);
  });
});
