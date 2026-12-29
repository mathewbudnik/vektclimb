// POST /api/log: the append-only ascent ledger (spec §4.3, §5.0–5.2, §5.10, §7.2).
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, HANDICAP } from '@vekt/engine';
import { LogResponseSchema, ProgressSchema, type LogResponse, type LogSend } from '@vekt/shared';
import { app, type Env } from '../src/index';
import { SEND_XP_SQL, isOpenAt, type OpenHours } from '../src/routes/log';
import { d1, migratedDb } from './d1';

const { sendPush } = vi.hoisted(() => ({ sendPush: vi.fn() }));
vi.mock('../src/push/webpush', () => ({ sendPush }));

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
/** What the GymRoom stub returns: the diffs of applyAscents, the layers of getState, or a failure. */
let roomDiffs: unknown[];
let roomLayers: unknown[];
let roomFails: boolean;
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
  pending = [];
  applied = [];
  roomDiffs = [];
  roomLayers = [];
  roomFails = false;
  const room = {
    applyAscents: async (a: unknown[]) => {
      applied.push(a);
      if (roomFails) throw new Error('room down');
      return roomDiffs;
    },
    getState: async () => {
      if (roomFails) throw new Error('room down');
      return { layers: roomLayers, asOf: NOW, version: 1 };
    },
  };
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

/** Work the routes handed to waitUntil, for log() to await. */
let pending: Promise<unknown>[] = [];
const post = (path: string, body: unknown, cookie?: string) =>
  app.fetch(
    new Request(`${ORIGIN}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ORIGIN,
        'cf-connecting-ip': `10.0.0.${++ipSeq}`,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
    env,
    { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException: () => {} } as unknown as ExecutionContext,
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

async function log(cookie: string, sends: LogSend[]): Promise<LogResponse> {
  const res = await post('/api/log', { gym: 'sst', sends }, cookie);
  expect(res.status).toBe(200);
  const body = LogResponseSchema.parse(await res.json());
  await Promise.all(pending.splice(0)); // the work after the answer, done before the test looks
  return body;
}

const count = (sql: string, ...args: (string | number)[]) =>
  (db.prepare(`select count(*) as n from ${sql}`).get(...args) as { n: number }).n;

const ascent = (clientId: string) =>
  db.prepare('select * from ascents where client_id = ?').get(clientId) as Record<string, unknown>;

describe('POST /api/log: auth and input', () => {
  it('is 401 without a session and 403 before the profile is done', async () => {
    expect((await post('/api/log', { gym: 'sst', sends: [send('v1')] })).status).toBe(401);
    const res = await post('/api/auth/preview', { key: KEY, name: 'No Profile' });
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const r = await post('/api/log', { gym: 'sst', sends: [send('v1')] }, cookie);
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: 'profile_incomplete' });
  });

  it('is 400 on a bad body (0 or 41 sends, non-uuid clientId)', async () => {
    const { cookie } = await player();
    expect((await post('/api/log', { gym: 'sst', sends: [] }, cookie)).status).toBe(400);
    const many = Array.from({ length: 41 }, () => send('v1'));
    expect((await post('/api/log', { gym: 'sst', sends: many }, cookie)).status).toBe(400);
    expect((await post('/api/log', { gym: 'sst', sends: [send('v1', { clientId: 'x' })] }, cookie)).status).toBe(400);
  });
});

describe('POST /api/log: scoring a send', () => {
  it('a verified at-tier send in hours: 100 points, kind at, counts, +10 XP, GymRoom told', async () => {
    const { cookie, id } = await player();
    const s = send('v1');
    const body = await log(cookie, [s]);
    expect(body.rejected).toEqual([]);
    expect(body.accepted).toEqual([
      { clientId: s.clientId, ascentId: expect.any(String), points: 100, kind: 'at', countsForTerritory: true, xp: 10, sentOnTry: null },
    ]);
    expect(body.tier).toEqual({ tier: 'BASE', provisional: true });
    expect(ascent(s.clientId)).toMatchObject({
      user_id: id,
      gym_id: 'sst',
      wall_id: 'w1',
      set_id: 's1',
      source: 'vekt',
      tier_at_send: 'BASE',
      geo_status: 'verified',
      counts_for_territory: 1,
      is_repeat: 0,
      reason: null,
      hold_until: null,
      logged_at: NOW,
      effective_at: NOW - 60_000,
    });
    expect(db.prepare('select xp, kind, ref_id from xp_ledger where user_id = ?').all(id)).toEqual([
      { xp: 10, kind: 'send', ref_id: body.accepted[0]!.ascentId },
    ]);
    expect(applied).toHaveLength(1);
    expect(applied[0]).toEqual([expect.objectContaining({ id: body.accepted[0]!.ascentId, climbId: 'v1' })]);
  });

  it('a flash at tier is 120', async () => {
    const { cookie } = await player();
    const body = await log(cookie, [send('v1', { isFlash: true })]);
    expect(body.accepted[0]).toMatchObject({ points: 120, kind: 'flash' });
  });

  it('an ungraded climb is saved with 0 points, no territory, reason ungraded, and still earns XP', async () => {
    const { cookie, id } = await player();
    const s = send('ung');
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ points: 0, kind: 'ungraded', countsForTerritory: false, reason: 'ungraded' });
    expect(ascent(s.clientId)).toMatchObject({ counts_for_territory: 0, reason: 'ungraded' });
    expect(count('xp_ledger where user_id = ?', id)).toBe(1);
  });

  it('a second send of the same climb in the same set is a repeat: 0 points, no XP', async () => {
    const { cookie, id } = await player();
    await log(cookie, [send('v1')]);
    const again = send('v1');
    const body = await log(cookie, [again, send('v1')]);
    expect(body.accepted.map((a) => [a.points, a.kind])).toEqual([
      [0, 'repeat'],
      [0, 'repeat'],
    ]);
    expect(ascent(again.clientId)).toMatchObject({ is_repeat: 1, counts_for_territory: 1 });
    expect(count('xp_ledger where user_id = ?', id)).toBe(1);
  });

  it('a tap time before the climb\'s set started (tappedAt 0, a phone clock far behind) is filed at the set start, never 1970', async () => {
    const { cookie } = await player();
    const s = send('v1', { tappedAt: 0 });
    await log(cookie, [s]);
    expect(ascent(s.clientId)).toMatchObject({ effective_at: NOW - 20 * 24 * HOUR });
  });

  it('a live tap from a phone whose clock is 100 days behind lands at the set start, inside the set, not out of sight', async () => {
    const { cookie } = await player();
    const s = send('v1', { tappedAt: NOW - 100 * 24 * HOUR });
    const body = await log(cookie, [s]);
    expect(body.accepted).toHaveLength(1);
    expect(ascent(s.clientId)).toMatchObject({ effective_at: NOW - 20 * 24 * HOUR, set_id: 's1' });
  });

  it('two devices logging one climb\'s first send at once: the one saved second is filed as a repeat, and said so', async () => {
    const { cookie, id } = await player();
    const real = env.DB.batch.bind(env.DB);
    // The other device's request commits its first send between this request's read and its batch.
    (env.DB as { batch: typeof real }).batch = async (stmts) => {
      (env.DB as { batch: typeof real }).batch = real;
      db.prepare(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send,
          logged_at, effective_at, geo_status, counts_for_territory) values ('other', 'other-c', ?, 'v1', 's1', 'w1', 'sst', 'vekt', 0, 0, 'BASE', ?, ?, 'verified', 1)`)
        .run(id, NOW, NOW - 60_000);
      return real(stmts);
    };
    const s = send('v1', { isFlash: true });
    const body = await log(cookie, [s]);
    expect(ascent(s.clientId)).toMatchObject({ is_repeat: 1, is_flash: 0, tries_before: null });
    expect(body.accepted[0]).toMatchObject({ points: 0, kind: 'repeat' });
    expect((applied[0] as { isRepeat: boolean }[])[0]).toMatchObject({ isRepeat: true, isFlash: false });
  });

  it('an outlier send ≥ 2 tiers above placement is held for 24 h (nominal stretch points)', async () => {
    const { cookie } = await player();
    const s = send('v5');
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ points: 130, kind: 'stretch', countsForTerritory: true, reason: 'held' });
    expect(ascent(s.clientId)).toMatchObject({ reason: 'held', hold_until: NOW + 24 * HOUR, counts_for_territory: 1 });
  });

  it('an unknown climb is rejected and nothing is written', async () => {
    const { cookie } = await player();
    const s = send('nope');
    const body = await log(cookie, [s]);
    expect(body.accepted).toEqual([]);
    expect(body.rejected).toEqual([{ clientId: s.clientId, reason: 'unknown_climb' }]);
    expect(count('ascents')).toBe(0);
  });

  it('recomputes the tier after insert: four V3 sends place the player in CORE', async () => {
    const { cookie, id } = await player();
    const body = await log(cookie, ['v3a', 'v3b', 'v3c', 'v3d'].map((c) => send(c)));
    // Each send was judged against the placement before this request (BASE): stretch.
    expect(body.accepted.map((a) => a.kind)).toEqual(['stretch', 'stretch', 'stretch', 'stretch']);
    expect(body.tier).toEqual({ tier: 'CORE', provisional: false });
    expect(db.prepare('select tier, provisional, promoted_at from player_tiers where user_id = ?').get(id)).toEqual({
      tier: 'CORE',
      provisional: 0,
      promoted_at: NOW,
    });
    // Next request: a V1 is now a warm-up.
    expect((await log(cookie, [send('v1')])).accepted[0]).toMatchObject({ points: 25, kind: 'warmup' });
  });

  it('a wall with nothing at your tier: its hardest lower tier scores as your grade (stand-in)', async () => {
    // The Cave's fresh set has Base climbs only; the Arch's set has Core climbs.
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values
      ('cave1', 's3', 0, 0, 0, 'V1', 1, '#000'), ('cave2', 's3', 1, 0, 0, 'V2', 2, '#000'), ('cave3', 's3', 2, 0, 0, 'V0', 0, '#000')`);
    const { cookie } = await player();
    expect((await log(cookie, ['v3a', 'v3b', 'v3c', 'v3d'].map((c) => send(c)))).tier).toEqual({ tier: 'CORE', provisional: false });
    const first = send('cave1');
    const body = await log(cookie, [first, send('cave2', { isFlash: true }), send('v1b')]);
    expect(body.accepted.map((a) => [a.points, a.kind])).toEqual([
      [100, 'at'],
      [120, 'flash'],
      [25, 'warmup'], // the Arch has Core climbs: easier ones stay warm-ups
    ]);
    // A retry of the same send comes back as it was.
    expect((await log(cookie, [first])).accepted[0]).toMatchObject({ points: 100, kind: 'at' });
  });

  it('a stripped climb at your tier does not block the stand-in (the sheet no longer lists it)', async () => {
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, removed_at) values
      ('cave1', 's3', 0, 0, 0, 'V1', 1, '#000', null), ('caveCore', 's3', 1, 0, 0, 'V3', 3, '#000', 1)`);
    const { cookie } = await player();
    expect((await log(cookie, ['v3a', 'v3b', 'v3c', 'v3d'].map((c) => send(c)))).tier).toEqual({ tier: 'CORE', provisional: false });
    expect((await log(cookie, [send('cave1')])).accepted[0]).toMatchObject({ points: 100, kind: 'at' });
  });
});

describe('POST /api/log: a gym that scores by the handicap', () => {
  beforeEach(() => db.exec(`update gyms set config_json = '${JSON.stringify({ ...DEFAULT_CONFIG, handicap: HANDICAP })}' where id = 'sst'`));

  it('scores each send against the climber’s own V grade, saves that grade, and says it on /api/me', async () => {
    const { cookie } = await player();
    // Four V3s, first ever: no grade known yet, so each counts as one grade above them.
    const first = await log(cookie, ['v3a', 'v3b', 'v3c', 'v3d'].map((id) => send(id)));
    expect(first.accepted.map((a) => [a.points, a.kind])).toEqual(Array(4).fill([120, 'stretch']));
    expect(ascent(first.accepted[0]!.clientId).level_at_send).toBe(0);
    const me = await app.fetch(new Request(`${ORIGIN}/api/me?gym=sst`, { headers: { cookie } }), env);
    expect(((await me.json()) as { tier: { level: number } }).tier.level).toBe(3);
    const next = await log(cookie, [send('v1', { isFlash: true }), send('v5')]);
    expect(next.accepted.map((a) => [a.points, a.kind])).toEqual([[120, 'flash'], [120, 'stretch']]);
    expect(applied.at(-1)).toEqual([expect.objectContaining({ levelAtSend: 3 }), expect.objectContaining({ levelAtSend: 3 })]);
  });

  it('pays 20 for a second try and 10 for a third, and the wall is scored with the same tries', async () => {
    const { cookie } = await player();
    const r = await log(cookie, [send('v3a'), send('v3b', { tries: 1 }), send('v3c', { tries: 2 }), send('v3d', { tries: 3 })]);
    expect(r.accepted.map((a) => a.points)).toEqual([120, 140, 130, 120]);
    expect(applied.at(-1)!.map((a) => (a as { triesBefore: number | null }).triesBefore)).toEqual([0, 1, 2, 3]);
  });

  it('a replayed send answers with the points it had then, whatever the climber’s grade is now', async () => {
    const { cookie } = await player();
    const s = send('v3a');
    const was = (await log(cookie, [s])).accepted[0]!.points;
    await log(cookie, ['v3b', 'v3c', 'v3d'].map((id) => send(id)));
    expect((await log(cookie, [s])).accepted[0]!.points).toBe(was);
  });
});

describe('Review Focus: the same offline queue posted twice', () => {
  it('returns the original results, writes nothing new, no double XP', async () => {
    const { cookie, id } = await player();
    const sends = [send('v1'), send('v1b', { isFlash: true }), send('v5')];
    const first = await log(cookie, sends);
    const second = await log(cookie, sends);
    expect(second).toEqual(first);
    expect(count('ascents')).toBe(3);
    expect(count('xp_ledger where user_id = ?', id)).toBe(3);
  });

  it('a clientId owned by another user is rejected without revealing that row', async () => {
    const a = await player('First Climber');
    const s = send('v1');
    await log(a.cookie, [s]);
    const b = await player('Second Climber');
    const body = await log(b.cookie, [{ ...s, climbId: 'v1b' }]);
    expect(body).toEqual({
      accepted: [],
      rejected: [{ clientId: s.clientId, reason: 'duplicate_client_id' }],
      tier: { tier: 'BASE', provisional: true },
    });
    expect(count('ascents where user_id = ?', b.id)).toBe(0);
  });
});

describe('a send that did not count does not use up the climb', () => {
  const xp = (id: string) => count('xp_ledger where user_id = ?', id);

  it.each([
    ['unverified', { geo: null }],
    ['outside_hours', { tappedAt: Date.UTC(2026, 10, 18, 11, 30) }], // Wed 05:30 CST
    ['stale', { tappedAt: NOW - 25 * HOUR }],
  ] as const)('%s first, then a verified send → 100 at, counts, no second XP', async (reason, over) => {
    const { cookie, id } = await player();
    const first = await log(cookie, [send('v1', over)]);
    expect(first.accepted[0]).toMatchObject({ reason, countsForTerritory: false, points: 0 });
    const s = send('v1');
    const second = await log(cookie, [s]);
    expect(second.accepted[0]).toMatchObject({ points: 100, kind: 'at', countsForTerritory: true });
    expect(second.accepted[0]!.reason).toBeUndefined();
    expect(ascent(s.clientId)).toMatchObject({ is_repeat: 0, counts_for_territory: 1 });
    expect(xp(id)).toBe(1);
    // A third, verified, is now a repeat.
    expect((await log(cookie, [send('v1')])).accepted[0]).toMatchObject({ points: 0, kind: 'repeat' });
  });

  it('the same within one request', async () => {
    const { cookie, id } = await player();
    // Yesterday's tap with no position takes nothing (a same-day one would be covered by the verified send).
    const body = await log(cookie, [send('v1', { geo: null, tappedAt: NOW - 20 * HOUR }), send('v1'), send('v1')]);
    expect(body.accepted.map((a) => [a.points, a.kind, a.reason])).toEqual([
      [0, 'at', 'stale'],
      [100, 'at', undefined],
      [0, 'repeat', undefined],
    ]);
    expect(xp(id)).toBe(1);
  });

  it('tier placement counts the verified send', async () => {
    const { cookie } = await player();
    const v3 = ['v3a', 'v3b', 'v3c', 'v3d'];
    expect((await log(cookie, v3.map((c) => send(c, { geo: null })))).tier).toEqual({ tier: 'BASE', provisional: true });
    expect((await log(cookie, v3.map((c) => send(c))))).toMatchObject({ tier: { tier: 'CORE', provisional: false } });
  });
});

describe('a climb removed from Plastic mid-set', () => {
  it('tapped before it left → saved and counts on its live set; after → set_ended_before_tap', async () => {
    const { cookie } = await player();
    const before = await log(cookie, [send('gone', { tappedAt: OLD_SET_END - 60_000 })]);
    expect(before.accepted[0]).toMatchObject({ points: 100, countsForTerritory: true });
    expect(before.accepted[0]!.reason).toBeUndefined();
    const after = send('gone', { tappedAt: OLD_SET_END });
    expect((await log(cookie, [after])).rejected).toEqual([{ clientId: after.clientId, reason: 'set_ended_before_tap' }]);
  });
});

describe('Review Focus: the wall was reset before the queue synced', () => {
  it('tapped before the set ended → saved on the old set as history only (old_set)', async () => {
    const { cookie, id } = await player();
    const s = send('old', { tappedAt: OLD_SET_END - 60_000 });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ points: 0, countsForTerritory: false, reason: 'old_set' });
    expect(ascent(s.clientId)).toMatchObject({ set_id: 's2', wall_id: 'w2', counts_for_territory: 0, reason: 'old_set' });
    expect(count('xp_ledger where user_id = ?', id)).toBe(1); // history + XP
  });

  it('tapped after the set ended → rejected set_ended_before_tap, nothing saved', async () => {
    const { cookie } = await player();
    const s = send('old', { tappedAt: OLD_SET_END + 60_000 });
    const body = await log(cookie, [s]);
    expect(body.rejected).toEqual([{ clientId: s.clientId, reason: 'set_ended_before_tap' }]);
    expect(count('ascents')).toBe(0);
  });
});

describe('Review Focus: geolocation denied, timed out, or no GPS', () => {
  it('accepts any reported accuracy (the engine caps the credit)', async () => {
    const { cookie } = await player();
    const body = await log(cookie, [send('v1', { geo: { ...FAR, accuracy: 500_000 } })]);
    expect(body.accepted[0]).toMatchObject({ reason: 'unverified', countsForTerritory: false });
  });

  it('geo null or far away → saved unverified, no territory, 0 points, still XP', async () => {
    const { cookie, id } = await player();
    const none = send('v1', { geo: null });
    const far = send('v1b', { geo: FAR });
    const body = await log(cookie, [none, far]);
    for (const a of body.accepted) expect(a).toMatchObject({ points: 0, countsForTerritory: false, reason: 'unverified' });
    expect(ascent(none.clientId)).toMatchObject({ geo_status: 'none', geo_json: null, reason: 'unverified' });
    expect(ascent(far.clientId)).toMatchObject({ geo_status: 'unverified', geo_json: JSON.stringify(FAR) });
    expect(count('xp_ledger where user_id = ?', id)).toBe(2);
  });
});

describe('Review Focus: the client clock is wrong', () => {
  it('a future tappedAt is clamped to now and counts', async () => {
    const { cookie } = await player();
    const s = send('v1', { tappedAt: NOW + 5 * HOUR });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ points: 100, countsForTerritory: true });
    expect(ascent(s.clientId)).toMatchObject({ effective_at: NOW, logged_at: NOW });
  });

  it('a tappedAt more than 24 h old is saved as history only (stale)', async () => {
    const { cookie } = await player();
    const s = send('v1', { tappedAt: NOW - 25 * HOUR });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ points: 0, countsForTerritory: false, reason: 'stale' });
    expect(ascent(s.clientId)).toMatchObject({ effective_at: NOW - 25 * HOUR, reason: 'stale' });
  });

  it('stale wins over every other reason (stale > old_set > outside_hours > unverified > ungraded)', async () => {
    const { cookie } = await player();
    // 25 h before NOW is Tuesday 11:00 CST (open), geo null, ungraded: stale is stored.
    const body = await log(cookie, [send('ung', { tappedAt: NOW - 25 * HOUR, geo: null })]);
    expect(body.accepted[0]!.reason).toBe('stale');
    // In hours, unverified beats ungraded.
    const b2 = await log(cookie, [send('ung', { geo: null })]);
    expect(b2.accepted[0]!.reason).toBe('unverified');
  });
});

describe('check-in decides territory', () => {
  const visit = (userId: string, day: string) =>
    db.prepare("insert into visits (user_id, gym_id, local_day, first_seen, last_seen) values (?, 'sst', ?, ?, ?)").run(userId, day, NOW - HOUR, NOW - HOUR);
  const WED_2330 = Date.UTC(2026, 10, 19, 5, 30); // Wed 18 Nov 23:30 CST, the gym closed at 23:00

  it('checked in earlier, logging from far away the same day: counts, no reason', async () => {
    const { cookie, id } = await player();
    visit(id, '2026-11-18');
    const body = await log(cookie, [send('v1', { geo: FAR, tappedAt: NOW })]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: true, points: 100 });
    expect(body.accepted[0]!.reason).toBeUndefined();
  });

  it('checked in, logging with no position at all: counts', async () => {
    const { cookie, id } = await player();
    visit(id, '2026-11-18');
    const body = await log(cookie, [send('v1', { geo: null })]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: true, points: 100 });
  });

  it('checked in, logging after closing but before midnight: counts', async () => {
    const { cookie, id } = await player();
    visit(id, '2026-11-18');
    vi.setSystemTime(WED_2330);
    const body = await log(cookie, [send('v1', { geo: FAR, tappedAt: WED_2330 })]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: true, points: 100 });
    expect(body.accepted[0]!.reason).toBeUndefined();
  });

  it('no visit, far away: unverified, 0 points, still +10 XP', async () => {
    const { cookie } = await player();
    const body = await log(cookie, [send('v1', { geo: FAR })]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: false, points: 0, reason: 'unverified', xp: 10 });
  });

  it('a verified tap while open records the visit and counts', async () => {
    const { cookie, id } = await player();
    expect(count('visits where user_id = ?', id)).toBe(0);
    const body = await log(cookie, [send('v1')]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: true, points: 100 });
    expect(db.prepare('select local_day, first_seen from visits where user_id = ?').all(id)).toEqual([
      { local_day: '2026-11-18', first_seen: NOW - 60_000 },
    ]);
  });

  it('Review Focus: tapped at the gym while open, synced after midnight with no visit row: counts, and a visit is written for the day of the tap', async () => {
    const { cookie, id } = await player();
    vi.setSystemTime(Date.UTC(2026, 10, 19, 13, 0)); // Thu 07:00 CST
    const tappedAt = Date.UTC(2026, 10, 19, 3, 0); // Wed 21:00 CST
    const body = await log(cookie, [send('v1', { tappedAt, geo: AT_GYM })]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: true, points: 100 });
    expect(body.accepted[0]!.reason).toBeUndefined();
    expect(db.prepare('select local_day from visits where user_id = ?').all(id)).toEqual([{ local_day: '2026-11-18' }]);
  });

  it('send before midnight, request after midnight: stale, XP paid, takes nothing', async () => {
    const { cookie, id } = await player();
    visit(id, '2026-11-18');
    vi.setSystemTime(Date.UTC(2026, 10, 19, 6, 5)); // Thu 00:05 CST
    const body = await log(cookie, [send('v1', { tappedAt: Date.UTC(2026, 10, 19, 5, 50), geo: FAR })]); // Wed 23:50 CST
    expect(body.accepted[0]).toMatchObject({ reason: 'stale', countsForTerritory: false, points: 0, xp: 10 });
  });

  it("yesterday's visit does not cover today", async () => {
    const { cookie, id } = await player();
    visit(id, '2026-11-17');
    const body = await log(cookie, [send('v1', { geo: FAR })]);
    expect(body.accepted[0]).toMatchObject({ reason: 'unverified', countsForTerritory: false });
  });

  it('a send with no position and a verified one in the same request both count, in either order', async () => {
    const { cookie, id } = await player();
    const a = await log(cookie, [send('v1', { geo: null }), send('v1b', { geo: AT_GYM })]);
    expect(a.accepted.map((r) => r.countsForTerritory)).toEqual([true, true]);
    expect(count('visits where user_id = ?', id)).toBe(1);
    db.exec('delete from visits');
    const b = await log(cookie, [send('v3a', { geo: AT_GYM }), send('v3b', { geo: null })]);
    expect(b.accepted.map((r) => r.countsForTerritory)).toEqual([true, true]);
  });

  it('two proven sends on one day leave exactly one visit row', async () => {
    const { cookie, id } = await player();
    await log(cookie, [send('v1'), send('v1b')]);
    expect(count('visits where user_id = ?', id)).toBe(1);
  });

  it('a proven send that is rejected (unknown climb) does not prove the day', async () => {
    const { cookie, id } = await player();
    const body = await log(cookie, [send('v1', { geo: null }), send('nope', { geo: AT_GYM })]);
    expect(body.rejected).toHaveLength(1);
    expect(body.accepted[0]).toMatchObject({ reason: 'unverified', countsForTerritory: false });
    expect(count('visits where user_id = ?', id)).toBe(0);
  });

  it('a verified tap outside a closed gym with no visit: outside_hours, and no visit is written', async () => {
    const { cookie, id } = await player();
    const at = Date.UTC(2026, 10, 18, 11, 30); // Wed 05:30 CST
    vi.setSystemTime(at);
    const body = await log(cookie, [send('v1', { tappedAt: at, geo: AT_GYM })]);
    expect(body.accepted[0]).toMatchObject({ reason: 'outside_hours', countsForTerritory: false });
    expect(count('visits where user_id = ?', id)).toBe(0);
  });
});

describe('open hours (gym timezone)', () => {
  it('a send outside hours, evaluated in Chicago time, earns no territory', async () => {
    const { cookie, id } = await player();
    // Wednesday 05:30 CST = 11:30 UTC: closed, though 11:30 UTC "looks" open.
    vi.setSystemTime(Date.UTC(2026, 10, 18, 11, 30));
    const body = await log(cookie, [send('v1', { tappedAt: Date.UTC(2026, 10, 18, 11, 30) })]);
    // The answer says what XP was granted (10 outside hours too), so the tick moment can show it.
    expect(body.accepted[0]).toMatchObject({ points: 0, countsForTerritory: false, reason: 'outside_hours', xp: 10 });
    expect(count('xp_ledger where user_id = ?', id)).toBe(1);
  });

  it('outside_hours needs a position at the gym; with none, a closed gym reads unverified', async () => {
    const { cookie } = await player();
    vi.setSystemTime(Date.UTC(2026, 10, 18, 11, 30));
    const at = Date.UTC(2026, 10, 18, 11, 30);
    expect((await log(cookie, [send('v1', { tappedAt: at, geo: AT_GYM })])).accepted[0]!.reason).toBe('outside_hours');
    expect((await log(cookie, [send('v1b', { tappedAt: at, geo: null })])).accepted[0]!.reason).toBe('unverified');
  });

  it('isOpenAt follows DST: Sunday 08:00 opening on both sides of the change', () => {
    // 1 Nov 2026, DST ends at 02:00: 13:30 UTC is 07:30 CST (closed), not 08:30 CDT.
    expect(isOpenAt(Date.UTC(2026, 10, 1, 13, 30), 'America/Chicago', HOURS)).toBe(false);
    expect(isOpenAt(Date.UTC(2026, 10, 1, 14, 30), 'America/Chicago', HOURS)).toBe(true);
    // 8 Mar 2026, DST starts: 13:30 UTC is 08:30 CDT (open), not 07:30 CST.
    expect(isOpenAt(Date.UTC(2026, 2, 8, 13, 30), 'America/Chicago', HOURS)).toBe(true);
    // Closing time is exclusive; the weekday is the local one (Sat 22:00 CST = Sun 04:00 UTC).
    expect(isOpenAt(Date.UTC(2026, 10, 22, 3, 59), 'America/Chicago', HOURS)).toBe(true);
    expect(isOpenAt(Date.UTC(2026, 10, 22, 4, 0), 'America/Chicago', HOURS)).toBe(false);
  });
});

describe('rate limits (counted in D1, per user)', () => {
  it('send XP is paid once per climb even when a racing request already wrote its own row', async () => {
    const { cookie, id } = await player();
    const body = await log(cookie, [send('v1')]);
    // The losing side of a race: its own unique ascent row, then its XP insert.
    db.prepare(
      `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at,
         effective_at, geo_status, counts_for_territory) values ('race', ?, ?, 'v1', 's1', 'w1', 'sst', 'vekt', 'BASE', ?, ?, 'none', 1)`,
    ).run(crypto.randomUUID(), id, NOW, NOW);
    db.prepare(SEND_XP_SQL).run('xp-race', id, 'sst', 10, 'race', NOW, 'v1');
    expect(db.prepare('select ref_id from xp_ledger where user_id = ?').all(id)).toEqual([
      { ref_id: body.accepted[0]!.ascentId },
    ]);
    // Another climb still pays.
    db.prepare(SEND_XP_SQL).run('xp-other', id, 'sst', 10, 'race', NOW, 'v1b');
    expect(count('xp_ledger where user_id = ?', id)).toBe(2);
  });

  it('a 6th request in one minute is HTTP 200 with every send rejected rate_limited', async () => {
    const { cookie } = await player();
    for (let i = 0; i < 5; i++) expect((await log(cookie, [send('v1')])).accepted).toHaveLength(1);
    const s = [send('v1b'), send('v3a')];
    const body = await log(cookie, s);
    expect(body.accepted).toEqual([]);
    expect(body.rejected).toEqual(s.map((x) => ({ clientId: x.clientId, reason: 'rate_limited' })));
    expect(count('ascents where client_id in (?, ?)', s[0]!.clientId, s[1]!.clientId)).toBe(0);
    // A minute later the same sends go through.
    vi.setSystemTime(NOW + 61_000);
    expect((await log(cookie, s)).accepted).toHaveLength(2);
  });

  it('caps sends at 30 per hour: the 31st is rejected rate_limited', async () => {
    const { cookie } = await player();
    const sends = Array.from({ length: 31 }, (_, i) => send(`bulk${i}`));
    const body = await log(cookie, sends);
    expect(body.accepted).toHaveLength(30);
    expect(body.rejected).toEqual([{ clientId: sends[30]!.clientId, reason: 'rate_limited' }]);
    // A replay of the accepted ones doesn't count against the cap again.
    const again = await log(cookie, sends.slice(0, 30));
    expect(again.accepted).toEqual(body.accepted);
  });

  it('the hourly cap holds against a parallel request: sends it fills the hour with first leave nothing behind', async () => {
    const { cookie, id } = await player();
    const s = send('v1');
    // A parallel request saves 30 sends between this one's count and its batch.
    const batch = env.DB.batch.bind(env.DB);
    env.DB.batch = (async (list: D1PreparedStatement[]) => {
      for (let i = 0; i < 30; i++) {
        db.prepare(
          `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at,
             effective_at, geo_status, counts_for_territory, is_repeat) values (?, ?, ?, 'v1b', 's1', 'w1', 'sst', 'vekt', 'BASE', ?, ?, 'none', 0, 1)`,
        ).run(`par${i}`, `par${i}`, id, NOW, NOW);
      }
      env.DB.batch = batch;
      return batch(list);
    }) as typeof env.DB.batch;
    const body = await log(cookie, [s]);
    expect(body.accepted).toEqual([]);
    expect(body.rejected).toEqual([{ clientId: s.clientId, reason: 'rate_limited' }]);
    expect(count('ascents where client_id = ?', s.clientId)).toBe(0);
    expect(count('xp_ledger where user_id = ?', id)).toBe(0);
    expect(applied).toEqual([]);
  });

  it('a CHECK failure that is not the cap is an error, not rate_limited', async () => {
    const { cookie, id } = await player();
    const batch = env.DB.batch.bind(env.DB);
    env.DB.batch = (async () => {
      env.DB.batch = batch;
      throw new Error('D1_ERROR: CHECK constraint failed: tier IN (...)');
    }) as typeof env.DB.batch;
    const res = await post('/api/log', { gym: 'sst', sends: [send('v1')] }, cookie);
    expect(res.status).toBe(500);
    expect(count('ascents where user_id = ?', id)).toBe(0);
  });
});

describe('fresh-set bar (spec §5.5)', () => {
  const addFresh = (n: number) => {
    const rows = Array.from({ length: n }, (_, i) => `('f${i}', 's3', ${i}, 0, 0, 'V1', 1, '#000')`);
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values ${rows.join(', ')}`);
    db.exec("update sets set fresh_target = 4 where id = 's3'");
  };
  const set3 = () => db.prepare("select status, fresh_progress, turf_started_at from sets where id = 's3'").get() as Record<string, unknown>;

  it('advances by the number of qualifying sends, and flips to turf at the target', async () => {
    addFresh(5);
    const { cookie } = await player();
    await log(cookie, [send('f0'), send('f1')]);
    expect(set3()).toMatchObject({ status: 'fresh', fresh_progress: 2, turf_started_at: null });
    await log(cookie, [send('f2'), send('f3')]);
    expect(set3()).toMatchObject({ status: 'turf', fresh_progress: 4, turf_started_at: NOW });
  });

  it('does not double-count a replayed batch', async () => {
    addFresh(5);
    const { cookie } = await player();
    const batch = [send('f0'), send('f1')];
    await log(cookie, batch);
    await log(cookie, batch);
    expect(set3().fresh_progress).toBe(2);
  });

  it('ignores sends that do not count: unverified, repeats, other walls', async () => {
    addFresh(5);
    const { cookie } = await player();
    await log(cookie, [send('f0', { geo: FAR })]); // unverified
    await log(cookie, [send('v1')]); // a turf wall
    expect(set3().fresh_progress).toBe(0);
    await log(cookie, [send('f1')]);
    await log(cookie, [send('f1')]); // repeat of a counted send
    expect(set3().fresh_progress).toBe(1);
  });
});

describe('climb bounties pay at the send', () => {
  const WEEK = Date.UTC(2026, 10, 16, 6); // Mon 16 Nov 00:00 CST
  const addBounty = (climb: string, o: { tier?: string; sealed?: number; reward?: number } = {}) => {
    const id = `sst:${WEEK}:${o.tier ?? 'BASE'}:c-${climb}`;
    db.prepare(
      `insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, created_at)
       values (?, 'sst', ?, ?, 'climb', 'c1', 'w1', ?, ?, ?, 10, 1)`,
    ).run(id, WEEK, o.tier ?? 'BASE', climb, o.sealed ?? 0, o.reward ?? 50);
    return id;
  };
  const bountyRows = () => db.prepare(`select id, user_id, xp, created_at from xp_ledger where kind = 'bounty' order by id`).all();

  it('the first counting send gets the full 50, the next player the 10 share, stamped like the send XP', async () => {
    const id = addBounty('v1');
    const a = await player('Ana');
    const b = await player('Bo');
    const sa = send('v1');
    const ra = await log(a.cookie, [sa]);
    expect(ra.bounties).toEqual([{ bountyId: id, clientId: sa.clientId, kind: 'full', xp: 50, sealed: false }]);
    const sb = send('v1');
    expect((await log(b.cookie, [sb])).bounties).toEqual([{ bountyId: id, clientId: sb.clientId, kind: 'share', xp: 10, sealed: false }]);
    const sendXp = db.prepare(`select created_at from xp_ledger where kind = 'send' and user_id = ?`).get(a.id) as { created_at: number };
    expect(bountyRows()).toEqual([
      { id: `bounty:${id}`, user_id: a.id, xp: 50, created_at: sendXp.created_at },
      { id: `bounty:${id}:${b.id}`, user_id: b.id, xp: 10, created_at: sendXp.created_at },
    ]);
  });

  it('a sealed bounty pays its stored reward and returns sealed: true', async () => {
    addBounty('v1', { sealed: 1, reward: 100 });
    const { cookie } = await player();
    expect((await log(cookie, [send('v1')])).bounties).toMatchObject([{ kind: 'full', xp: 100, sealed: true }]);
  });

  it('a repeat, an uncounted send and a send in another band pay nothing', async () => {
    addBounty('v1b');
    addBounty('v3a', { tier: 'CORE' });
    const { cookie } = await player();
    // Before any verified tap today: a visit made by the first send would cover the closed-hours one.
    const outside = await log(cookie, [send('v1b', { tappedAt: Date.UTC(2026, 10, 18, 11, 30) })]);
    expect(outside.accepted[0]).toMatchObject({ reason: 'outside_hours' });
    expect(outside.bounties).toBeUndefined();
    const first = await log(cookie, [send('v1')]);
    expect(first.bounties).toBeUndefined();
    const repeat = await log(cookie, [send('v1'), send('v1')]);
    expect(repeat.bounties).toBeUndefined();
    expect((await log(cookie, [send('v3a')])).bounties).toBeUndefined(); // BASE player, CORE bounty
    expect(bountyRows()).toEqual([]);
  });

  it('a replay pays a climb bounty the first request saved the send but never paid (cut off after the commit), once, stamped as then', async () => {
    const id = addBounty('v1');
    const { cookie, id: me } = await player();
    const s = send('v1');
    // The claim fails after the send is saved (the bounties table is out of reach for the first request).
    db.exec('alter table bounties rename to bounties_away');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await log(cookie, [s])).bounties).toBeUndefined();
    err.mockRestore();
    db.exec('alter table bounties_away rename to bounties');
    expect(bountyRows()).toEqual([]);
    const paidAt = (db.prepare(`select created_at from xp_ledger where kind = 'send'`).get() as { created_at: number }).created_at;
    vi.setSystemTime(NOW + HOUR);
    const replay = await log(cookie, [s]);
    expect(replay.bounties).toEqual([{ bountyId: id, clientId: s.clientId, kind: 'full', xp: 50, sealed: false }]);
    expect(bountyRows()).toEqual([{ id: `bounty:${id}`, user_id: me, xp: 50, created_at: paidAt }]);
    expect((await log(cookie, [s])).bounties).toBeUndefined(); // already paid: nothing more
    expect(bountyRows()).toHaveLength(1);
  });

  it('a replay that lands after the league week closed pays the missed bounty at the replay time', async () => {
    addBounty('v1');
    const { cookie } = await player();
    const s = send('v1');
    db.exec('alter table bounties rename to bounties_away');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await log(cookie, [s]);
    err.mockRestore();
    db.exec('alter table bounties_away rename to bounties');
    const later = NOW + 6 * 24 * HOUR; // the next Tuesday: a new league week
    vi.setSystemTime(later);
    expect((await log(cookie, [s])).bounties).toHaveLength(1);
    expect(bountyRows()).toEqual([expect.objectContaining({ created_at: later })]);
  });

  it('a replay of a deleted send pays no bounty', async () => {
    addBounty('v1');
    const { cookie } = await player();
    const s = send('v1');
    db.exec('alter table bounties rename to bounties_away');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await log(cookie, [s]);
    err.mockRestore();
    db.exec('alter table bounties_away rename to bounties');
    db.prepare(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) select id, user_id, client_id, ? from ascents where client_id = ?`).run(NOW, s.clientId);
    expect((await log(cookie, [s])).bounties).toBeUndefined();
    expect(bountyRows()).toEqual([]);
  });

  it('a held send pays nothing at log time', async () => {
    addBounty('v5');
    const { cookie } = await player();
    const body = await log(cookie, [send('v5')]);
    expect(body.accepted[0]).toMatchObject({ reason: 'held' });
    expect(body.bounties).toBeUndefined();
    expect(bountyRows()).toEqual([]);
  });
});

describe('a taken wall nudges the loser\'s push', () => {
  /** POST /api/log with an execution context whose waitUntil promises the test can await. */
  async function logWithCtx(cookie: string, sends: LogSend[]) {
    const waitUntil = vi.fn();
    const req = new Request(`${ORIGIN}/api/log`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.0.0.${++ipSeq}`, cookie },
      body: JSON.stringify({ gym: 'sst', sends }),
    });
    const res = await app.fetch(req, env, { waitUntil, passThroughOnException: () => {} } as unknown as ExecutionContext);
    expect(res.status).toBe(200);
    return waitUntil;
  }

  beforeEach(() => {
    sendPush.mockReset();
    sendPush.mockResolvedValue('ok');
  });

  it("a take nudges the loser's push sweep", async () => {
    const ana = await player('Ana');
    const me = await player('Mat');
    db.exec(`update players set home_gym_id = 'sst', push_baseline_at = 1, push_new_set = 0 where id = '${ana.id}'`);
    db.exec(`insert into push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
      values ('ps-ana', '${ana.id}', 'https://push.example.invalid/ana', 'key', 'secret', 0)`);
    // GymRoom records the take while applyAscents runs, as the real one does.
    const room = {
      applyAscents: async () =>
        void db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
          values ('take1', 'sst', 'w1:BASE', 'w1', 'wall', 'BASE', 'lost', '${ana.id}', '${me.id}', ${NOW})`),
    };
    env.GYM_ROOM = { idFromName: (n: string) => n, get: () => room } as unknown as Env['GYM_ROOM'];

    const waitUntil = await logWithCtx(me.cookie, [send('v1')]);
    await Promise.all(waitUntil.mock.calls.map(([p]) => p));
    expect(sendPush.mock.calls.map(([, sub, payload]) => [sub.endpoint, payload.body])).toEqual([
      ['https://push.example.invalid/ana', 'Mat took the Arch'],
    ]);
  });

  it('a nudge that fails is logged, never left to reject', async () => {
    const ana = await player('Ana');
    const me = await player('Mat');
    const room = {
      applyAscents: async () =>
        void db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
          values ('take2', 'sst', 'w1:BASE', 'w1', 'wall', 'BASE', 'lost', '${ana.id}', '${me.id}', ${NOW})`),
    };
    env.GYM_ROOM = { idFromName: (n: string) => n, get: () => room } as unknown as Env['GYM_ROOM'];
    const prepare = env.DB.prepare.bind(env.DB);
    const spy = vi.spyOn(env.DB, 'prepare').mockImplementation((sql: string) => {
      if (sql.includes('FROM push_subscriptions s')) throw new Error('db down');
      return prepare(sql);
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    const waitUntil = await logWithCtx(me.cookie, [send('v1')]);
    for (const [p] of waitUntil.mock.calls) await expect(p).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('take nudge failed', expect.any(Error));
    spy.mockRestore();
    error.mockRestore();
  });

  it('a log that takes nothing nudges no one', async () => {
    const me = await player('Mat');
    const waitUntil = await logWithCtx(me.cookie, [send('v1')]);
    await Promise.all(waitUntil.mock.calls.map(([p]) => p));
    expect(sendPush).not.toHaveBeenCalled();
  });
});

describe('XP for taking a piece and a wall', () => {
  // One layer per wall, whatever tier the climbers send at.
  const layer = (unit: string, holder: string | null) => ({
    key: unit, unit, unitKind: 'wall', holder: holder ? { userId: holder, displayName: 'x' } : null,
    heldPct: 1, contested: false, fading: false, standings: [],
  });
  /** A diff that hands `unit` to `holder`. */
  const takes = (unit: string, holder: string) => ({ key: unit, before: null, after: layer(unit, holder), flipped: true });
  const capture = () => db.prepare("select kind, xp, ref_id from xp_ledger where kind like 'capture%' order by kind").all() as { kind: string; xp: number; ref_id: string }[];
  const wallOfPieces = () => {
    db.exec(`insert into regions (id, gym_id, name, wall_ids_json) values ('r1', 'sst', 'Front', '["w1","w2"]')`);
    db.exec(`update walls set region_id = 'r1'`);
  };

  it('taking a piece pays 15 on top of the send: xp 25, one capture row', async () => {
    const me = await player();
    roomDiffs = [takes('w1', me.id)];
    const r = await log(me.cookie, [send('v1')]);
    expect(r.accepted[0]!.xp).toBe(25);
    const a = ascent(r.accepted[0]!.clientId);
    expect(capture()).toEqual([{ kind: 'capture', xp: 15, ref_id: a.id }]);
  });

  it('the answer carries each wall the log changed, as it stands after the send; regions and untouched walls are left out', async () => {
    const me = await player();
    roomDiffs = [takes('w1', me.id), { key: 'r1', before: null, after: { ...layer('r1', me.id), unitKind: 'region' }, flipped: true }];
    const r = (await log(me.cookie, [send('v1')])) as { walls?: { unit: string; holder: { userId: string } | null }[] };
    expect(r.walls?.map((w) => [w.unit, w.holder?.userId])).toEqual([['w1', me.id]]);
  });

  it('a log that changes no wall sends no walls field', async () => {
    const me = await player();
    const r = (await log(me.cookie, [send('v1')])) as { walls?: unknown };
    expect(r.walls).toBeUndefined();
  });

  it('a send that takes nothing pays 10 and writes no capture row', async () => {
    const me = await player();
    const r = await log(me.cookie, [send('v1')]);
    expect(r.accepted[0]!.xp).toBe(10);
    expect(capture()).toEqual([]);
  });

  /** A climb on Cave (w2), whose live set is s3. */
  const caveClimb = (id: string) =>
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values ('${id}', 's3', 50, 0, 0, 'V1', 1, '#000')`);

  it('taking the last piece of a wall pays 15 + 30: xp 55', async () => {
    const me = await player();
    wallOfPieces();
    caveClimb('cave1');
    roomDiffs = [takes('w1', me.id), takes('w2', me.id)];
    roomLayers = [layer('w1', me.id), layer('w2', me.id)];
    const r = await log(me.cookie, [send('v1'), send('cave1')]);
    expect(r.accepted.map((a) => a.xp)).toEqual([25, 55]);
    expect(capture().map((c) => [c.kind, c.xp])).toEqual([['capture', 15], ['capture', 15], ['capture_wall', 30]]);
  });

  it('a wall with a piece the player does not hold pays no wall bonus', async () => {
    const me = await player();
    wallOfPieces();
    roomDiffs = [takes('w1', me.id)];
    roomLayers = [layer('w1', me.id), layer('w2', 'someone-else')];
    const r = await log(me.cookie, [send('v1')]);
    expect(r.accepted[0]!.xp).toBe(25);
    expect(capture().map((c) => c.kind)).toEqual(['capture']);
  });

  it('two sends on one piece in a batch: the bonus is on the first only (25 and 10)', async () => {
    const me = await player();
    roomDiffs = [takes('w1', me.id)];
    const r = await log(me.cookie, [send('v1'), send('v1b')]);
    expect(r.accepted.map((a) => a.xp)).toEqual([25, 10]);
    expect(capture()).toHaveLength(1);
  });

  it('Review Focus: the same queue posted twice returns 25 again and writes no second row', async () => {
    const me = await player();
    roomDiffs = [takes('w1', me.id)];
    const q = [send('v1')];
    expect((await log(me.cookie, q)).accepted[0]!.xp).toBe(25);
    expect((await log(me.cookie, q)).accepted[0]!.xp).toBe(25);
    expect(capture()).toHaveLength(1);
  });

  it('GymRoom throwing pays the send XP only and the log still succeeds', async () => {
    const me = await player();
    roomFails = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await log(me.cookie, [send('v1')]);
    expect(r.accepted[0]!.xp).toBe(10);
    expect(capture()).toEqual([]);
  });

  it('a diff that flips a piece this request did not send on pays nothing', async () => {
    const me = await player();
    roomDiffs = [takes('w2', me.id)];
    const r = await log(me.cookie, [send('v1')]);
    expect(r.accepted[0]!.xp).toBe(10);
    expect(capture()).toEqual([]);
  });

  it('a diff that hands the piece to someone else pays nothing', async () => {
    const me = await player();
    roomDiffs = [takes('w1', 'someone-else')];
    expect((await log(me.cookie, [send('v1')])).accepted[0]!.xp).toBe(10);
    expect(capture()).toEqual([]);
  });

  it("taking the wall's one layer pays 15 whatever tier the send was at", async () => {
    const me = await player();
    roomDiffs = [takes('w1', me.id)];
    const r = await log(me.cookie, [send('v1')]);
    expect(ascent(r.accepted[0]!.clientId).tier_at_send).toBe('BASE'); // a new player
    expect(r.accepted[0]!.xp).toBe(25);
    expect(capture().map((c) => [c.kind, c.xp])).toEqual([['capture', 15]]);
  });

  it('a held send pays no capture XP', async () => {
    const me = await player();
    roomDiffs = [takes('w1', me.id)];
    const r = await log(me.cookie, [send('v5')]); // two tiers above a new player: held
    expect(ascent(r.accepted[0]!.clientId).reason).toBe('held');
    expect(r.accepted[0]!.xp).toBe(10);
    expect(capture()).toEqual([]);
  });

  it('a repeat pays nothing even when its piece flips', async () => {
    const me = await player();
    await log(me.cookie, [send('v1')]);
    roomDiffs = [takes('w1', me.id)];
    const r = await log(me.cookie, [send('v1', { isRepeat: true })]);
    expect(r.accepted[0]!.xp).toBe(0);
    expect(capture()).toEqual([]);
  });
});

describe('takes in the answer', () => {
  const lenaHolds = { userId: 'lena', displayName: 'Lena' };
  const layerFor = (holder: { userId: string; displayName: string }) => ({
    key: 'w1', unit: 'w1', unitKind: 'wall', holder, heldPct: 1, contested: false, fading: false,
    standings: [{ userId: holder.userId, displayName: holder.displayName, live: 330 }, { userId: holder.userId === 'lena' ? 'x' : 'lena', displayName: 'Lena', live: 300 }],
  });

  it('reports a wall taken from Lena with when she took it', async () => {
    const me = await player();
    db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('h1', 'sst', 'w1', 'w1', 'wall', 'BASE', 'held', 'lena', null, ${NOW - 9 * 24 * HOUR})`);
    roomDiffs = [{
      key: 'w1',
      before: { ...layerFor(lenaHolds), standings: [{ userId: 'lena', displayName: 'Lena', live: 300 }, { userId: me.id, displayName: 'Test Climber', live: 100 }] },
      after: { ...layerFor({ userId: me.id, displayName: 'Test Climber' }), standings: [{ userId: me.id, displayName: 'Test Climber', live: 330 }, { userId: 'lena', displayName: 'Lena', live: 300 }] },
      flipped: true,
    }];
    const res = await post('/api/log', { gym: 'sst', sends: [send('v1')] }, me.cookie);
    const body = LogResponseSchema.parse(await res.json());
    expect(body.takes).toEqual([{ wallId: 'w1', from: { userId: 'lena', name: 'Lena' }, mine: 330, theirs: 300, heldSince: NOW - 9 * 24 * HOUR }]);
  });

  it('leaves out the takes key when nothing was taken', async () => {
    const me = await player();
    const res = await post('/api/log', { gym: 'sst', sends: [send('v1')] }, me.cookie);
    expect(await res.json()).not.toHaveProperty('takes');
  });
});

describe('tries are frozen on the send', () => {
  const addTries = (userId: string, climbId: string, n: number, day = '2026-11-18') =>
    db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${userId}', '${climbId}', 'sst', '${day}', ${n}, ${NOW})`);

  it('a send after 5 tries stores tries_before 5 and returns sentOnTry 6', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 3);
    addTries(id, 'v1', 2, '2026-11-17');
    const s = send('v1', { tries: 5 });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ sentOnTry: 6, points: 100, kind: 'at' });
    expect(ascent(s.clientId)).toMatchObject({ tries_before: 5, is_flash: 0 });
  });

  it('tries force a marked flash to a plain send', async () => {
    const { cookie } = await player();
    const s = send('v1', { isFlash: true, tries: 2 });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ points: 100, kind: 'at', sentOnTry: 3 });
    expect(ascent(s.clientId)).toMatchObject({ is_flash: 0, tries_before: 2 });
    expect(applied[0]).toEqual([expect.objectContaining({ isFlash: false })]);
  });

  it('a repeat is stored as no flash, even when marked one', async () => {
    const { cookie } = await player();
    const first = send('v1');
    await log(cookie, [first]);
    const again = send('v1', { isFlash: true, isRepeat: true });
    await log(cookie, [again]);
    expect(ascent(again.clientId)).toMatchObject({ is_repeat: 1, is_flash: 0 });
  });

  it('a flash with no tries returns sentOnTry 1', async () => {
    const { cookie } = await player();
    const s = send('v1', { isFlash: true });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ points: 120, kind: 'flash', sentOnTry: 1 });
    expect(ascent(s.clientId)).toMatchObject({ is_flash: 1, tries_before: 0 });
  });

  it('missing tries uses the server sum', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 4);
    const s = send('v1', { isFlash: true });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ sentOnTry: 5, kind: 'at' });
    expect(ascent(s.clientId)).toMatchObject({ tries_before: 4, is_flash: 0 });
  });

  it('the larger of client tries and server sum wins', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 4);
    const s = send('v1', { tries: 2 });
    expect((await log(cookie, [s])).accepted[0]!.sentOnTry).toBe(5);
    const t = send('v1b', { tries: 7 });
    expect((await log(cookie, [t])).accepted[0]!.sentOnTry).toBe(8);
  });

  it('a repeat stores no tries and returns no sentOnTry', async () => {
    const { cookie } = await player();
    await log(cookie, [send('v1')]);
    const again = send('v1', { tries: 3 });
    const body = await log(cookie, [again]);
    expect(body.accepted[0]).toMatchObject({ kind: 'repeat', sentOnTry: null });
    expect(ascent(again.clientId)).toMatchObject({ is_repeat: 1, tries_before: null });
  });

  it('only the first send carries tries, even when that send did not count', async () => {
    const { cookie, id } = await player();
    addTries(id, 'ung', 5);
    const first = send('ung');
    expect((await log(cookie, [first])).accepted[0]).toMatchObject({ countsForTerritory: false, sentOnTry: 6 });
    const second = send('ung', { tries: 5 });
    const body = await log(cookie, [second]);
    expect(body.accepted[0]!.sentOnTry).toBeNull();
    expect(ascent(second.clientId)).toMatchObject({ tries_before: null });
  });

  it('replay keeps sentOnTry', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 5);
    const sends = [send('v1'), send('v1b', { isFlash: true })];
    const first = await log(cookie, sends);
    expect(first.accepted.map((a) => a.sentOnTry)).toEqual([6, 1]);
    expect(await log(cookie, sends)).toEqual(first);
  });
});

describe('POST /api/log: game off', () => {
  const gameOffEnv = (slugs: string) => {
    env = { ...env, GAME_OFF_GYMS: slugs } as Env;
  };

  it('a send at a game-off gym is saved with reason game_off, 0 points, no XP, and GymRoom is not told', async () => {
    gameOffEnv('sst');
    const { cookie, id } = await player();
    const s = send('v1');
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ reason: 'game_off', countsForTerritory: false, points: 0, xp: 0 });
    expect(ascent(s.clientId)).toMatchObject({ counts_for_territory: 0, reason: 'game_off' });
    expect(count('xp_ledger where user_id = ?', id)).toBe(0);
    expect(applied).toEqual([]);
  });

  it('game_off wins over stale and unverified', async () => {
    gameOffEnv('sst');
    const { cookie } = await player();
    const body = await log(cookie, [send('v1', { geo: FAR })]);
    expect(body.accepted[0]).toMatchObject({ reason: 'game_off', countsForTerritory: false });
  });

  it('game_off wins over stale', async () => {
    gameOffEnv('sst');
    const { cookie } = await player();
    const body = await log(cookie, [send('v1', { tappedAt: NOW - 25 * HOUR })]);
    expect(body.accepted[0]).toMatchObject({ reason: 'game_off', countsForTerritory: false });
  });

  it('a game-off send still shows in progress', async () => {
    gameOffEnv('sst');
    const { cookie } = await player();
    await log(cookie, [send('v1')]);
    const res = await app.request(`${ORIGIN}/api/me/progress`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++ipSeq}`, cookie } }, env);
    expect(res.status).toBe(200);
    const progress = ProgressSchema.parse(await res.json());
    expect(progress.pyramid.all.rows.find((r) => r.grade === 1)?.sends).toBe(1);
  });

  it('a game-off send writes no player_tiers row', async () => {
    gameOffEnv('sst');
    const { cookie, id } = await player();
    await log(cookie, [send('v1')]);
    expect(count('player_tiers where user_id = ?', id)).toBe(0);
  });

  it('a game-off send does not block the XP when the same climb is sent with the game on', async () => {
    gameOffEnv('sst');
    const { cookie, id } = await player();
    await log(cookie, [send('v1')]);
    expect(count('xp_ledger where user_id = ?', id)).toBe(0);
    gameOffEnv('');
    const body = await log(cookie, [send('v1')]);
    expect(body.accepted[0]).toMatchObject({ xp: 10 });
    expect(count('xp_ledger where user_id = ?', id)).toBe(1);
  });

  it('re-logging a climb at a game-off gym freezes tries on the first send only', async () => {
    gameOffEnv('sst');
    const { cookie } = await player();
    const first = send('v1', { tries: 3 });
    expect((await log(cookie, [first])).accepted[0]).toMatchObject({ sentOnTry: 4 });
    expect(ascent(first.clientId)).toMatchObject({ tries_before: 3 });
    const second = send('v1', { tries: 5, isFlash: true });
    await log(cookie, [second]);
    expect(ascent(second.clientId)).toMatchObject({ tries_before: null });
  });

  it('a game-on gym is unchanged', async () => {
    gameOffEnv('memorial');
    const { cookie } = await player();
    const s = send('v1');
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ points: 100, kind: 'at', countsForTerritory: true, xp: 10 });
    expect(applied).toHaveLength(1);
  });
});

describe('logging a send: the same answer from fewer reads (D37b)', () => {
  const WEEK = Date.UTC(2026, 10, 16, 6); // Mon 16 Nov 00:00 CST
  const NATIVE = 'capacitor://localhost';
  let reads = 0;
  let ran: string[] = [];
  const sqlOf = new WeakMap<object, string>();
  /** env.DB, counting every statement run (a batch counts each of its statements) and keeping its SQL. */
  function counted(inner: D1Database): D1Database {
    const wrap = (s: D1PreparedStatement, sql: string): D1PreparedStatement =>
      new Proxy(s, {
        get(t, k) {
          const v = Reflect.get(t, k) as unknown;
          if (k === 'bind')
            return (...a: unknown[]) => {
              const b = wrap((v as (...a: unknown[]) => D1PreparedStatement)(...a), sql);
              sqlOf.set(b, sql);
              return b;
            };
          if (k === 'all' || k === 'first' || k === 'run' || k === 'raw')
            return (...a: unknown[]) => {
              reads++;
              ran.push(sql);
              return (v as (...a: unknown[]) => unknown)(...a);
            };
          return v;
        },
      });
    return {
      prepare: (sql: string) => {
        const s = wrap(inner.prepare(sql), sql);
        sqlOf.set(s, sql);
        return s;
      },
      batch: (stmts: D1PreparedStatement[]) => {
        reads += stmts.length;
        for (const s of stmts) ran.push(sqlOf.get(s) ?? '');
        return inner.batch(stmts);
      },
    } as unknown as D1Database;
  }

  /** POST /api/log with an execution context; the reads before the answer, and a settle that awaits the work after it. */
  async function logAs(auth: Record<string, string>, sends: LogSend[], origin = ORIGIN) {
    const later: Promise<unknown>[] = [];
    const req = new Request(`${ORIGIN}/api/log`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, 'cf-connecting-ip': `10.0.0.${++ipSeq}`, ...auth },
      body: JSON.stringify({ gym: 'sst', sends }),
    });
    const before = reads;
    ran = [];
    const res = await app.fetch(req, env, { waitUntil: (p: Promise<unknown>) => later.push(p), passThroughOnException: () => {} } as unknown as ExecutionContext);
    const pathReads = reads - before;
    const pathSql = ran;
    ran = [];
    const body = (await res.json()) as LogResponse;
    return { status: res.status, body, pathReads, pathSql, settle: () => Promise.all(later) };
  }

  /** A signed-in player by bearer token, as the phone app signs in. */
  async function bearerPlayer(name: string) {
    const login = await app.request(
      `${ORIGIN}/api/auth/preview`,
      { method: 'POST', headers: { 'content-type': 'application/json', origin: NATIVE, 'cf-connecting-ip': `10.0.0.${++ipSeq}` }, body: JSON.stringify({ key: KEY, name }) },
      env,
    );
    const token = login.headers.get('set-auth-token')!;
    const auth = { authorization: `Bearer ${token}` };
    const profile = await app.request(
      `${ORIGIN}/api/me/profile`,
      { method: 'POST', headers: { 'content-type': 'application/json', origin: NATIVE, 'cf-connecting-ip': `10.0.0.${++ipSeq}`, ...auth }, body: JSON.stringify({ displayName: name, birthYear: 1990 }) },
      env,
    );
    expect(profile.status).toBe(200);
    const { id } = db.prepare('select id from players where display_name = ?').get(name) as { id: string };
    return { auth, id };
  }

  beforeEach(() => {
    reads = 0;
    env.DB = counted(d1(db));
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values ('f0', 's3', 0, 0, 0, 'V1', 1, '#000')`);
    db.exec("update sets set fresh_target = 4 where id = 's3'");
    for (const c of ['v1', 'v3a', 'f0'])
      db.prepare(
        `insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, created_at)
         values (?, 'sst', ?, 'BASE', 'climb', ?, 'w1', ?, ?, 50, 10, 1)`,
      ).run(`b-${c}`, WEEK, `c-${c}`, c, c === 'v3a' ? 1 : 0);
  });

  const cid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const addTries = (userId: string, climbId: string, n: number) =>
    db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${userId}', '${climbId}', 'sst', '2026-11-18', ${n}, ${NOW})`);
  // Server tries on two climbs, two bounties (one sealed) and a fresh-set climb, a repeat in the same batch,
  // a held outlier, an ungraded climb and an unknown one.
  const batch = (): LogSend[] => [
    send('v1', { clientId: cid(1), tries: 1 }),
    send('v1', { clientId: cid(2) }),
    send('v3a', { clientId: cid(3) }),
    send('f0', { clientId: cid(4), isFlash: true }),
    send('v5', { clientId: cid(5) }),
    send('ung', { clientId: cid(6) }),
    send('nope', { clientId: cid(7) }),
  ];
  const golden = {
    accepted: [
      { clientId: cid(1), points: 100, kind: 'at', countsForTerritory: true, xp: 10, sentOnTry: 4 },
      { clientId: cid(2), points: 0, kind: 'repeat', countsForTerritory: true, xp: 0, sentOnTry: null },
      { clientId: cid(3), points: 130, kind: 'stretch', countsForTerritory: true, xp: 10, sentOnTry: 3 },
      { clientId: cid(4), points: 120, kind: 'flash', countsForTerritory: true, xp: 10, sentOnTry: 1 },
      { clientId: cid(5), points: 130, kind: 'stretch', countsForTerritory: true, xp: 10, sentOnTry: null, reason: 'held' },
      { clientId: cid(6), points: 0, kind: 'ungraded', countsForTerritory: false, xp: 10, sentOnTry: null, reason: 'ungraded' },
    ],
    rejected: [{ clientId: cid(7), reason: 'unknown_climb' }],
    tier: { tier: 'BASE', provisional: true },
    // The weekly cap is two fulls: the third bounty pays the share.
    bounties: [
      { bountyId: 'b-v1', clientId: cid(1), kind: 'full', xp: 50, sealed: false },
      { bountyId: 'b-v3a', clientId: cid(3), kind: 'full', xp: 50, sealed: true },
      { bountyId: 'b-f0', clientId: cid(4), kind: 'share', xp: 10, sealed: false },
    ],
  };
  const withoutIds = (b: LogResponse) => ({ ...b, accepted: b.accepted.map(({ ascentId: _, ...a }) => a) });

  it('a mixed batch answers the same, signed in by cookie', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 3);
    addTries(id, 'v3a', 2);
    const r = await logAs({ cookie }, batch());
    expect(r.status).toBe(200);
    expect(withoutIds(r.body)).toEqual(golden);
    await r.settle();
    expect(db.prepare("select status, fresh_progress from sets where id = 's3'").get()).toEqual({ status: 'fresh', fresh_progress: 1 });
  });

  it('a mixed batch answers the same, signed in by bearer token', async () => {
    const { auth, id } = await bearerPlayer('Phone Climber');
    addTries(id, 'v1', 3);
    addTries(id, 'v3a', 2);
    const r = await logAs(auth, batch(), NATIVE);
    expect(r.status).toBe(200);
    expect(withoutIds(r.body)).toEqual(golden);
  });

  it('signed out is still 401', async () => {
    const r = await logAs({}, batch());
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ error: 'unauthorized' });
  });

  it('reads the tries of every first send in one query', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 3);
    addTries(id, 'v3a', 2);
    const r = await logAs({ cookie }, batch());
    expect(r.pathSql.filter((q) => q.includes('FROM climb_tries'))).toHaveLength(1);
    await r.settle();
  });

  it('a batch of repeats reads no tries', async () => {
    const { cookie } = await player();
    await (await logAs({ cookie }, [send('v1')])).settle();
    const r = await logAs({ cookie }, [send('v1')]);
    expect(r.body.accepted[0]).toMatchObject({ kind: 'repeat' });
    expect(r.pathSql.filter((q) => q.includes('FROM climb_tries'))).toHaveLength(0);
    await r.settle();
  });

  it('reads the bounty rows of every claimable send in one query', async () => {
    const { cookie } = await player();
    const r = await logAs({ cookie }, batch());
    expect(r.body.bounties).toHaveLength(3);
    expect(r.pathSql.filter((q) => q.includes('FROM bounties') && q.includes('climb_id'))).toHaveLength(1);
    await r.settle();
  });

  /** Holds every statement whose SQL matches until the returned release is called. */
  function hold(match: (sql: string) => boolean) {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const inner = env.DB;
    const gated = (s: D1PreparedStatement, sql: string): D1PreparedStatement =>
      new Proxy(s, {
        get(t, k) {
          const v = Reflect.get(t, k) as (...a: unknown[]) => unknown;
          if (k === 'bind') return (...a: unknown[]) => gated(v.apply(t, a) as D1PreparedStatement, sql);
          if (match(sql) && (k === 'all' || k === 'first' || k === 'run')) return (...a: unknown[]) => gate.then(() => v.apply(t, a));
          return typeof v === 'function' ? v.bind(t) : v;
        },
      });
    env.DB = { prepare: (sql: string) => gated(inner.prepare(sql), sql), batch: (b: D1PreparedStatement[]) => inner.batch(b) } as unknown as D1Database;
    return release;
  }

  it('answers without waiting for the look-up of who lost a wall, which runs after', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 3);
    addTries(id, 'v3a', 2);
    const lost = (q: string) => q.includes("type = 'lost'");
    const release = hold(lost);
    const r = await logAs({ cookie }, batch());
    expect(withoutIds(r.body)).toEqual(golden);
    release();
    await r.settle();
    expect(ran.filter(lost)).toHaveLength(1);
  });

  it('answers without waiting for the fresh-set bar to be checked, which runs after', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 3);
    addTries(id, 'v3a', 2);
    const freshSet = (q: string) => q.includes("status = 'fresh' AND ended_at IS NULL LIMIT 1");
    const release = hold(freshSet);
    const r = await logAs({ cookie }, batch());
    expect(withoutIds(r.body)).toEqual(golden);
    release();
    await r.settle();
    expect(db.prepare("select status, fresh_progress from sets where id = 's3'").get()).toEqual({ status: 'fresh', fresh_progress: 1 });
  });

  it('the fresh-set bar is saved with the send: work after the answer that never runs loses no progress', async () => {
    db.exec("update sets set fresh_target = 2 where id = 's3'");
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values
      ('f1', 's3', 1, 0, 0, 'V1', 1, '#000'), ('f2', 's3', 2, 0, 0, 'V1', 1, '#000')`);
    const { cookie } = await player();
    // The work after the answer never finishes (held for good, as a lost waitUntil would be): the bar is still right.
    const db0 = env.DB;
    hold((q) => q.includes("status = 'fresh' AND ended_at IS NULL LIMIT 1"));
    expect((await logAs({ cookie }, [send('f0'), send('f1')])).status).toBe(200);
    expect(db.prepare("select status, fresh_progress from sets where id = 's3'").get()).toEqual({ status: 'fresh', fresh_progress: 2 });
    env.DB = db0;
    // The next send on the wall checks the bar again, so a missed flip happens then.
    await (await logAs({ cookie }, [send('f2')])).settle();
    expect(db.prepare("select status, fresh_progress, turf_started_at from sets where id = 's3'").get()).toEqual({ status: 'turf', fresh_progress: 3, turf_started_at: NOW });
  });

  it('the answer waits on 42 statements, down from 53 (each batched statement counted)', async () => {
    const { cookie, id } = await player();
    addTries(id, 'v1', 3);
    addTries(id, 'v3a', 2);
    // Hold the first read of each piece of work after the answer, so only what the answer waits on is counted.
    const after = (q: string) => q.includes("type = 'lost'") || q.includes("status = 'fresh' AND ended_at IS NULL LIMIT 1");
    const release = hold(after);
    const r = await logAs({ cookie }, batch());
    expect(withoutIds(r.body)).toEqual(golden);
    expect(r.pathReads - r.pathSql.filter(after).length).toBe(42);
    release();
    await r.settle();
  });
});
