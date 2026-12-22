// POST /api/climbs/:id/scout and the timeout lock (Scout & Lock spec).
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { LogResponseSchema, ScoutResponseSchema, type LogSend, type ScoutVote } from '@vekt/shared';
import { app, type Env } from '../src/index';
import type { OpenHours } from '../src/routes/log';
import { lockDueScouts } from '../src/scout';
import { d1, migratedDb } from './d1';

const KEY = 'a'.repeat(32);
const ORIGIN = 'http://localhost';
const HOUR = 3_600_000;
const GYM = { lat: 29.7712244, lng: -95.3774621 };
const AT_GYM = { ...GYM, accuracy: 20 };
const FAR = { lat: 29.8, lng: -95.5, accuracy: 20 }; // ~12 km away
const HOURS: OpenHours = {
  mon: ['06:00', '23:00'],
  tue: ['06:00', '23:00'],
  wed: ['06:00', '23:00'],
  thu: ['06:00', '23:00'],
  fri: ['06:00', '23:00'],
  sat: ['08:00', '22:00'],
  sun: ['08:00', '20:00'],
};
// Wednesday 18 Nov 2026, 12:00 in Houston (CST, UTC−6): the gym is open.
const NOW = Date.UTC(2026, 10, 18, 18, 0, 0);
const OLD_SET_END = NOW - 2 * HOUR;

let db: DatabaseSync;
let env: Env;
let applied: unknown[][];
let ipSeq = 0;

function seed() {
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('sst', 'sst', 'SST', 'America/Chicago', ${GYM.lat}, ${GYM.lng}, '${JSON.stringify(HOURS)}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
    ('w1', 'sst', 'Arch', '[]', '{}', 0), ('w2', 'sst', 'Cave', '[]', '{}', 1)`);
  db.exec(`insert into sets (id, wall_id, status, started_at, ended_at) values
    ('s1', 'w1', 'turf', ${NOW - 20 * 24 * HOUR}, null),
    ('s2', 'w2', 'archived', ${NOW - 40 * 24 * HOUR}, ${OLD_SET_END}),
    ('s3', 'w2', 'fresh', ${OLD_SET_END}, null)`);
  const climb = (id: string, set: string, grade: number | null, i: number) =>
    `('${id}', '${set}', ${i}, 0, 0, '${grade === null ? 'V?' : `V${grade}`}', ${grade ?? 'null'}, '#000')`;
  const rows = [
    climb('v1', 's1', 1, 0),
    climb('v1b', 's1', 1, 1),
    climb('v5', 's1', 5, 2),
    climb('ung', 's1', null, 3),
    climb('v3a', 's1', 3, 4),
    climb('v3b', 's1', 3, 5),
    climb('v3c', 's1', 3, 6),
    climb('v3d', 's1', 3, 7),
    climb('old', 's2', 1, 0),
    climb('gone', 's1', 1, 8),
    ...Array.from({ length: 31 }, (_, i) => climb(`bulk${i}`, 's1', 0, 10 + i)),
  ];
  db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color)
    values ${rows.join(', ')}`);
  // Left Plastic mid-set; its set is still live.
  db.exec(`update climbs set removed_at = ${OLD_SET_END} where id = 'gone'`);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db = migratedDb();
  seed();
  applied = [];
  const room = { applyAscents: async (a: unknown[]) => void applied.push(a) };
  env = {
    DB: d1(db),
    ENVIRONMENT: 'preview',
    KAYA_IMPORT_ENABLED: 'false',
    BETTER_AUTH_SECRET: 's'.repeat(64),
    PREVIEW_LOGIN_KEY: KEY,
    GYM_ROOM: { idFromName: (n: string) => n, get: () => room },
  } as unknown as Env;
});

afterEach(() => vi.useRealTimers());

const post = (path: string, body: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ORIGIN,
        'cf-connecting-ip': `10.0.0.${++ipSeq}`,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    },
    env,
  );

/** A signed-in player who has passed the 18+ gate; returns the cookie header and user id. */
async function player(name = 'Test Climber') {
  const res = await post('/api/auth/preview', { key: KEY, name });
  expect(res.status).toBe(200);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  expect((await post('/api/me/profile', { displayName: name, birthYear: 1990 }, cookie)).status).toBe(200);
  const { id } = db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const send = (climbId: string, over: Partial<LogSend> = {}): LogSend => ({
  clientId: crypto.randomUUID(),
  climbId,
  isFlash: false,
  isRepeat: false,
  tappedAt: NOW - 60_000,
  geo: AT_GYM,
  ...over,
});

async function log(cookie: string, sends: LogSend[]) {
  const res = await post('/api/log', { gym: 'sst', sends }, cookie);
  expect(res.status).toBe(200);
  return LogResponseSchema.parse(await res.json());
}



const DAY = 24 * HOUR;
const CLIMB = 'v3a'; // setter grade V3, in the pilot gym's BASE-friendly range

const scout = (cookie: string | undefined, climbId: string, vote: unknown) => post(`/api/climbs/${climbId}/scout`, vote, cookie);
const vote = (gradeOffset: ScoutVote['gradeOffset'], styles: ScoutVote['styles'] = []): ScoutVote => ({ gradeOffset, styles });

/** A new player with a counting send on `climbId`. */
async function scoutable(name: string, climbId = CLIMB) {
  const p = await player(name);
  const body = await log(p.cookie, [send(climbId)]);
  expect(body.accepted[0]).toMatchObject({ countsForTerritory: true });
  return p;
}

const xpRows = (userId: string) =>
  db.prepare("select xp, kind from xp_ledger where user_id = ? and kind like 'scout%' order by kind").all(userId);
const climbRow = () => db.prepare('select * from climbs where id = ?').get(CLIMB) as Record<string, unknown>;

describe('a scout vote and the open grade vote (K7)', () => {
  const gradeVote = (userId: string) =>
    (db.prepare('select grade_vote g from climb_ratings where user_id = ? and climb_id = ?').get(userId, CLIMB) as { g: number | null } | undefined)?.g;

  it('copies the grade answer when the climber has no open vote', async () => {
    const p = await scoutable('Hana');
    expect((await scout(p.cookie, CLIMB, vote(1))).status).toBe(200);
    expect(gradeVote(p.id)).toBe(1);
  });

  it('keeps an open vote the climber already has', async () => {
    const p = await scoutable('Ines');
    db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${p.id}', '${CLIMB}', 3, -1, ${NOW}, ${NOW})`);
    expect((await scout(p.cookie, CLIMB, vote(1))).status).toBe(200);
    expect(gradeVote(p.id)).toBe(-1);
  });

  it('fills a stars-only row, and writes nothing for a null answer', async () => {
    const p = await scoutable('Jun');
    db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${p.id}', '${CLIMB}', 3, null, ${NOW}, ${NOW})`);
    expect((await scout(p.cookie, CLIMB, vote(0))).status).toBe(200);
    expect(gradeVote(p.id)).toBe(0);
    const q = await scoutable('Kit');
    expect((await scout(q.cookie, CLIMB, vote(null))).status).toBe(200);
    expect(gradeVote(q.id)).toBeUndefined();
  });
});

describe('the scout copy leaves closed grades alone (K7)', () => {
  const gradeVote = (userId: string, climb: string) =>
    (db.prepare('select grade_vote g from climb_ratings where user_id = ? and climb_id = ?').get(userId, climb) as { g: number | null } | undefined)?.g;

  it('copies nothing on an ungraded climb', async () => {
    const p = await scoutable('Lia', 'v3b');
    db.exec("update climbs set grade_numeric = null, grade_label = 'V?' where id = 'v3b'"); // the grade went away after the send
    expect((await scout(p.cookie, 'v3b', vote(1))).status).toBe(200);
    expect(gradeVote(p.id, 'v3b')).toBeUndefined();
  });

  it('copies nothing while the gym hides this set\'s grade', async () => {
    db.exec(`insert into setter_gyms (gym_id, hide_grades_days, hide_grades_days_rope) values ('sst', 30, 30)`);
    const p = await scoutable('Mo');
    expect((await scout(p.cookie, CLIMB, vote(1))).status).toBe(200);
    expect(gradeVote(p.id, CLIMB)).toBeUndefined();
  });
});

describe('POST /api/climbs/:id/scout: who can scout', () => {
  it('is 401 signed out, 400 on a bad vote, 404 on an unknown climb', async () => {
    expect((await scout(undefined, CLIMB, vote(0))).status).toBe(401);
    const { cookie } = await scoutable('Valid');
    expect((await scout(cookie, CLIMB, { gradeOffset: 2, styles: [] })).status).toBe(400);
    expect((await scout(cookie, CLIMB, { gradeOffset: 0, styles: ['nope'] })).status).toBe(400);
    expect((await scout(cookie, CLIMB, { gradeOffset: 0, styles: ['terrain-slab', 'holds-jug', 'holds-crimp'] })).status).toBe(400);
    expect((await scout(cookie, 'missing', vote(0))).status).toBe(404);
  });

  it('is 403 not_eligible with no send, an outside-hours send, or a held send', async () => {
    const none = await player('NoSend');
    const res = await scout(none.cookie, CLIMB, vote(0));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not_eligible' });

    const night = await player('Night');
    const r = await log(night.cookie, [send(CLIMB, { tappedAt: NOW - 9 * HOUR })]); // 03:00 in Houston
    expect(r.accepted[0]).toMatchObject({ countsForTerritory: false, reason: 'outside_hours' });
    expect((await scout(night.cookie, CLIMB, vote(0))).status).toBe(403);

    const held = await player('Held');
    const h = await log(held.cookie, [send('v5')]); // a BASE player jumping to V5 is held
    expect(h.accepted[0]).toMatchObject({ countsForTerritory: true, reason: 'held' });
    expect((await scout(held.cookie, 'v5', vote(0))).status).toBe(403);
    expect(db.prepare('select count(*) as n from climb_scouts').get()).toEqual({ n: 0 });
  });
});

describe('POST /api/climbs/:id/scout: voting', () => {
  it('the first vote pays +15 XP and reports 1 of 5; a repeat is 409 already_scouted', async () => {
    const { cookie, id } = await scoutable('First');
    const res = await scout(cookie, CLIMB, vote(1, ['terrain-slab']));
    expect(res.status).toBe(200);
    expect(ScoutResponseSchema.parse(await res.json())).toEqual({ scoutNo: 1, scoutsSoFar: 1, locked: false, xp: 15 });
    expect(xpRows(id)).toEqual([{ xp: 15, kind: 'scout' }]);
    expect(db.prepare('select grade_offset, styles_json from climb_scouts').all()).toEqual([
      { grade_offset: 1, styles_json: '["terrain-slab"]' },
    ]);

    const again = await scout(cookie, CLIMB, vote(0));
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'already_scouted' });
    expect(xpRows(id)).toHaveLength(1);
  });

  it('a skipped vote (null grade, no styles) still counts and pays', async () => {
    const { cookie, id } = await scoutable('Skipper');
    expect((await scout(cookie, CLIMB, vote(null))).status).toBe(200);
    expect(xpRows(id)).toEqual([{ xp: 15, kind: 'scout' }]);
  });

  it('the 5th vote locks the median grade and 3-of-5 styles, pays accurate scouts +10; a 6th is 409 window_full', async () => {
    const offsets = [1, 1, 0, 1, -1] as const;
    const styles: ScoutVote['styles'][] = [
      ['terrain-slab', 'holds-jug'],
      ['terrain-slab'],
      ['terrain-slab', 'holds-jug'],
      ['movement-dyno'],
      [],
    ];
    const players = [];
    for (let i = 0; i < 6; i++) players.push(await scoutable(`Scout${i}`));
    let last: unknown;
    for (let i = 0; i < 5; i++) {
      const res = await scout(players[i]!.cookie, CLIMB, vote(offsets[i]!, styles[i]!));
      expect(res.status).toBe(200);
      last = ScoutResponseSchema.parse(await res.json());
      if (i < 4) expect(last).toMatchObject({ locked: false, scoutNo: i + 1 });
    }
    expect(last).toEqual({ scoutNo: 5, scoutsSoFar: 5, locked: true, consensusGrade: 4, consensusStyles: ['terrain-slab'], xp: 15 });
    expect(climbRow()).toMatchObject({ consensus_grade: 4, consensus_styles_json: '["terrain-slab"]', scout_locked_at: NOW });
    // The median offset is +1: scouts 0, 1 and 3 voted it. Scout 4 (-1) cast the locking vote and is not accurate.
    expect(xpRows(players[0]!.id)).toEqual([{ xp: 15, kind: 'scout' }, { xp: 10, kind: 'scout_accurate' }]);
    expect(xpRows(players[1]!.id)).toEqual([{ xp: 15, kind: 'scout' }, { xp: 10, kind: 'scout_accurate' }]);
    expect(xpRows(players[2]!.id)).toEqual([{ xp: 15, kind: 'scout' }]);
    expect(xpRows(players[3]!.id)).toEqual([{ xp: 15, kind: 'scout' }, { xp: 10, kind: 'scout_accurate' }]);
    expect(xpRows(players[4]!.id)).toEqual([{ xp: 15, kind: 'scout' }]);

    const sixth = await scout(players[5]!.cookie, CLIMB, vote(0));
    expect(sixth.status).toBe(409);
    expect(await sixth.json()).toEqual({ error: 'window_full' });
    expect(xpRows(players[5]!.id)).toEqual([]);
  });

  it('setter grade never goes below V0 when the median is softer', async () => {
    db.exec("update climbs set grade_numeric = 0, grade_label = 'V0' where id = 'v3a'");
    for (let i = 0; i < 5; i++) {
      const p = await scoutable(`Soft${i}`);
      expect((await scout(p.cookie, CLIMB, vote(-1))).status).toBe(200);
    }
    expect(climbRow()).toMatchObject({ consensus_grade: 0 });
  });
});

describe('timeout lock (cron)', () => {
  async function scoutedBy(n: number) {
    for (let i = 0; i < n; i++) {
      const p = await scoutable(`Timed${n}-${i}`);
      expect((await scout(p.cookie, CLIMB, vote(0, ['holds-jug']))).status).toBe(200);
    }
  }

  it('locks 3 scouts once the first is over 14 days old; leaves it open before that', async () => {
    await scoutedBy(3);
    expect(await lockDueScouts(env.DB, NOW + 13 * DAY)).toBe(0);
    expect(climbRow()).toMatchObject({ scout_locked_at: null });
    expect(await lockDueScouts(env.DB, NOW + 15 * DAY)).toBe(1);
    expect(climbRow()).toMatchObject({ consensus_grade: 3, consensus_styles_json: '["holds-jug"]', scout_locked_at: NOW + 15 * DAY });
    expect(db.prepare("select count(*) as n from xp_ledger where kind = 'scout_accurate'").get()).toEqual({ n: 3 });
    expect(await lockDueScouts(env.DB, NOW + 16 * DAY)).toBe(0); // already locked
  });

  it('does not lock 2 scouts, however old', async () => {
    await scoutedBy(2);
    expect(await lockDueScouts(env.DB, NOW + 60 * DAY)).toBe(0);
    expect(climbRow()).toMatchObject({ scout_locked_at: null, consensus_grade: null });
  });

  it('the cron pass does not re-read a climb with too few scouts to ever lock', async () => {
    await scoutedBy(2);
    db.exec(`update sets set ended_at = ${NOW + HOUR} where id = 's1'`);
    const read: unknown[][] = [];
    const watch = (st: D1PreparedStatement): D1PreparedStatement =>
      ({ ...st, bind: (...a: unknown[]) => watch(st.bind(...a)), all: async () => { const r = await st.all(); read.push(r.results); return r; } }) as unknown as D1PreparedStatement;
    const spy = { ...env.DB, prepare: (sql: string) => watch(env.DB.prepare(sql)) } as D1Database;
    expect(await lockDueScouts(spy, NOW + 60 * DAY)).toBe(0);
    expect(read[0]).toEqual([]);
  });

  it('locks 3 scouts when the set has ended', async () => {
    await scoutedBy(3);
    db.exec(`update sets set ended_at = ${NOW + HOUR} where id = 's1'`);
    expect(await lockDueScouts(env.DB, NOW + 2 * HOUR)).toBe(1);
    expect(climbRow()).toMatchObject({ scout_locked_at: NOW + 2 * HOUR });
  });
});
