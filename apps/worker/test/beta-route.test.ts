// Beta clips: PUT/GET/DELETE /api/beta/climbs/:id, /api/beta/counts, PUT /api/beta/clips/:id/poster, signed /api/beta/media.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BETA_MAX_TOTAL_BYTES, BetaCountsSchema, BetaListSchema } from '@vekt/shared';
import { app } from '../src/index';
import { sweepBeta } from '../src/beta';
import { DAY, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  seed();
});
afterEach(() => vi.useRealTimers());

const seed = () => f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY})`);

const call = (method: string, path: string, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    { method, headers: { origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++ip}`, ...(cookie ? { cookie } : {}) } },
    f.env,
  );

/** A raw-body PUT: `length` null leaves Content-Length off. */
const putRaw = (path: string, cookie: string | undefined, o: { type: string; bytes?: Uint8Array; length?: number | null }) => {
  const bytes = o.bytes ?? new Uint8Array(10).map((_, i) => i);
  const length = o.length === undefined ? bytes.length : o.length;
  return app.request(
    `${ORIGIN}${path}`,
    {
      method: 'PUT',
      headers: {
        origin: ORIGIN, 'content-type': o.type, 'cf-connecting-ip': `10.9.1.${++ip}`,
        ...(length === null ? {} : { 'content-length': String(length) }),
        ...(cookie ? { cookie } : {}),
      },
      body: bytes,
    },
    f.env,
  );
};

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.2.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.9.3.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const climb = (id: string, removedAt: number | null = null) =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, removed_at)
    values ('${id}', 's1', ${++seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0, ${removedAt ?? 'null'})`);

const upload = async (cookie: string, climbId: string, kind = 'send', type = 'video/mp4', bytes?: Uint8Array) => {
  const res = await putRaw(`/api/beta/climbs/${climbId}?kind=${kind}&durationMs=12000`, cookie, { type, bytes });
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
};

const list = async (cookie: string, climbId: string) => {
  const res = await call('GET', `/api/beta/climbs/${climbId}`, cookie);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return BetaListSchema.parse(await res.json());
};

const counts = async (cookie: string, ids: string[]) => {
  const res = await call('GET', `/api/beta/counts?climbs=${ids.join(',')}`, cookie);
  expect(res.status).toBe(200);
  return BetaCountsSchema.parse(await res.json());
};

const rows = () => f.db.prepare('select id, user_id, climb_id, kind, duration_ms, bytes, content_type, has_poster from beta_clips').all();

describe('beta routes', () => {
  it('upload stores the clip and lists it with signed urls', async () => {
    const me = await player('Mat');
    climb('c1');
    const id = await upload(me.cookie, 'c1');
    expect(f.r2.has(`beta/${id}.mp4`)).toBe(true);
    expect(f.r2.get(`beta/${id}.mp4`)!.bytes.length).toBe(10);
    expect(rows()).toEqual([{ id, user_id: me.id, climb_id: 'c1', kind: 'send', duration_ms: 12000, bytes: 10, content_type: 'video/mp4', has_poster: 0 }]);
    const { enabled, clips } = await list(me.cookie, 'c1');
    expect(enabled).toBe(true);
    expect(clips).toHaveLength(1);
    expect(clips[0]).toMatchObject({ id, userId: me.id, name: 'Mat', own: true, kind: 'send', durationMs: 12000, createdAt: NOW, posterUrl: null });
    expect(clips[0]!.videoUrl).toMatch(/^\/api\/beta\/media\/[^/]+\/video\?exp=\d+&sig=/);
  });

  it('duration is clamped to 0..60000 and the type comes from the allow-list', async () => {
    const me = await player('Mat');
    climb('c1');
    climb('c2');
    expect((await putRaw('/api/beta/climbs/c1?kind=try&durationMs=999999', me.cookie, { type: 'video/QuickTime; codecs=hvc1' })).status).toBe(201);
    expect((await putRaw('/api/beta/climbs/c2?kind=try&durationMs=-5', me.cookie, { type: 'video/webm' })).status).toBe(201);
    expect(f.db.prepare('select climb_id, duration_ms, content_type from beta_clips order by climb_id').all()).toEqual([
      { climb_id: 'c1', duration_ms: 60000, content_type: 'video/quicktime' },
      { climb_id: 'c2', duration_ms: 0, content_type: 'video/webm' },
    ]);
    expect([...f.r2.keys()].map((k) => k.split('.')[1]).sort()).toEqual(['mov', 'webm']);
  });

  it('signed out list is 401', async () => {
    climb('c1');
    const res = await call('GET', '/api/beta/climbs/c1');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'signed_out' });
    expect((await call('GET', '/api/beta/counts?climbs=c1')).status).toBe(401);
    expect((await putRaw('/api/beta/climbs/c1?kind=send', undefined, { type: 'video/mp4' })).status).toBe(401);
    expect(f.r2.size).toBe(0);
  });

  it('status is public and says whether the bucket is bound', async () => {
    const on = await call('GET', '/api/beta/status');
    expect(on.status).toBe(200);
    expect(on.headers.get('cache-control')).toBe('public, max-age=300');
    expect(await on.json()).toEqual({ enabled: true });
    f = fixture({ beta: false });
    const off = await call('GET', '/api/beta/status');
    expect(off.status).toBe(200);
    expect(off.headers.get('cache-control')).toBe('public, max-age=300');
    expect(await off.json()).toEqual({ enabled: false });
  });

  it('disabled without binding', async () => {
    f = fixture({ beta: false });
    seed();
    const me = await player('Mat');
    climb('c1');
    expect(await list(me.cookie, 'c1')).toEqual({ enabled: false, clips: [] });
    expect(await counts(me.cookie, ['c1'])).toEqual({ enabled: false, counts: {} });
    const res = await putRaw('/api/beta/climbs/c1?kind=send', me.cookie, { type: 'video/mp4' });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'disabled' });
    expect(rows()).toEqual([]);
  });

  it('rejects html 415, no length 411, over 100 MB 413, removed climb 404, bad kind 400, and writes nothing', async () => {
    const me = await player('Mat');
    climb('c1');
    climb('gone', NOW - DAY);
    expect((await putRaw('/api/beta/climbs/c1?kind=send', me.cookie, { type: 'text/html' })).status).toBe(415);
    expect((await putRaw('/api/beta/climbs/c1?kind=send', me.cookie, { type: 'video/mp4', length: null })).status).toBe(411);
    expect((await putRaw('/api/beta/climbs/c1?kind=send', me.cookie, { type: 'video/mp4', length: 100_000_001 })).status).toBe(413);
    expect((await putRaw('/api/beta/climbs/gone?kind=send', me.cookie, { type: 'video/mp4' })).status).toBe(404);
    expect((await putRaw('/api/beta/climbs/nope?kind=send', me.cookie, { type: 'video/mp4' })).status).toBe(404);
    expect((await putRaw('/api/beta/climbs/c1?kind=flash', me.cookie, { type: 'video/mp4' })).status).toBe(400);
    expect(f.r2.size).toBe(0);
    expect(rows()).toEqual([]);
  });

  it('a suspended climber cannot upload', async () => {
    const me = await player('Mat');
    climb('c1');
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${me.id}'`);
    const res = await putRaw('/api/beta/climbs/c1?kind=send', me.cookie, { type: 'video/mp4' });
    expect(res.status).toBe(403);
    expect(f.r2.size).toBe(0);
  });

  it('second upload replaces the first and deletes its objects', async () => {
    const me = await player('Mat');
    climb('c1');
    const first = await upload(me.cookie, 'c1', 'try', 'video/quicktime');
    expect((await putRaw(`/api/beta/clips/${first}/poster`, me.cookie, { type: 'image/jpeg' })).status).toBe(200);
    expect([...f.r2.keys()].sort()).toEqual([`beta/${first}.jpg`, `beta/${first}.mov`]);
    vi.setSystemTime(NOW + 1000);
    const second = await upload(me.cookie, 'c1', 'send');
    expect(second).not.toBe(first);
    expect([...f.r2.keys()]).toEqual([`beta/${second}.mp4`]);
    expect(rows()).toEqual([{ id: second, user_id: me.id, climb_id: 'c1', kind: 'send', duration_ms: 12000, bytes: 10, content_type: 'video/mp4', has_poster: 0 }]);
  });

  it('two overlapping uploads of one clip leave only the winning video in the bucket', async () => {
    const me = await player('Mat');
    climb('c1');
    const bucket = f.env.BETA as unknown as { put: (...a: unknown[]) => Promise<unknown> };
    const put = bucket.put.bind(bucket);
    let overlapped = false;
    bucket.put = async (...a: unknown[]) => {
      if (!overlapped) {
        overlapped = true;
        await upload(me.cookie, 'c1'); // the second upload lands while the first one's body is still arriving
      }
      return put(...a);
    };
    const winner = await upload(me.cookie, 'c1');
    expect(rows()).toMatchObject([{ id: winner }]);
    expect([...f.r2.keys()]).toEqual([`beta/${winner}.mp4`]);
  });

  it('poster: owner only, jpeg only, at most 300000 bytes', async () => {
    const me = await player('Mat');
    const other = await player('Lena');
    climb('c1');
    const id = await upload(me.cookie, 'c1');
    expect((await putRaw(`/api/beta/clips/${id}/poster`, other.cookie, { type: 'image/jpeg' })).status).toBe(404);
    expect((await putRaw('/api/beta/clips/nope/poster', me.cookie, { type: 'image/jpeg' })).status).toBe(404);
    expect((await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/png' })).status).toBe(415);
    expect((await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg', length: 300_001 })).status).toBe(413);
    expect(f.r2.has(`beta/${id}.jpg`)).toBe(false);
    expect((await list(me.cookie, 'c1')).clips[0]!.posterUrl).toBeNull();
    const res = await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg', bytes: new Uint8Array(300_000) });
    expect(res.status).toBe(200);
    expect(f.r2.get(`beta/${id}.jpg`)!.bytes.length).toBe(300_000);
    expect(f.db.prepare('select has_poster from beta_clips').get()).toEqual({ has_poster: 1 });
    expect((await list(me.cookie, 'c1')).clips[0]!.posterUrl).toMatch(/^\/api\/beta\/media\/[^/]+\/poster\?exp=\d+&sig=/);
  });

  it('media: signed full body, ranges, expired and swapped sigs refused, nosniff', async () => {
    const me = await player('Mat');
    climb('c1');
    climb('c2');
    const bytes = new Uint8Array(200).map((_, i) => i % 256);
    const id = await upload(me.cookie, 'c1', 'send', 'video/mp4', bytes);
    const otherId = await upload(me.cookie, 'c2');
    const url = (await list(me.cookie, 'c1')).clips[0]!.videoUrl;
    const otherUrl = (await list(me.cookie, 'c2')).clips[0]!.videoUrl;

    const full = await app.request(`${ORIGIN}${url}`, {}, f.env);
    expect(full.status).toBe(200);
    expect(full.headers.get('content-type')).toBe('video/mp4');
    expect(full.headers.get('x-content-type-options')).toBe('nosniff');
    expect(full.headers.get('accept-ranges')).toBe('bytes');
    expect(full.headers.get('cache-control')).toBe('private, max-age=3600');
    expect(full.headers.get('content-length')).toBe('200');
    expect(new Uint8Array(await full.arrayBuffer())).toEqual(bytes);

    const head = await app.request(`${ORIGIN}${url}`, { headers: { range: 'bytes=0-1' } }, f.env);
    expect(head.status).toBe(206);
    expect(head.headers.get('content-range')).toBe('bytes 0-1/200');
    expect(head.headers.get('content-length')).toBe('2');
    expect(head.headers.get('x-content-type-options')).toBe('nosniff');
    expect([...new Uint8Array(await head.arrayBuffer())]).toEqual([0, 1]);

    const tail = await app.request(`${ORIGIN}${url}`, { headers: { range: 'bytes=100-' } }, f.env);
    expect(tail.status).toBe(206);
    expect(tail.headers.get('content-range')).toBe('bytes 100-199/200');
    expect((await tail.arrayBuffer()).byteLength).toBe(100);

    const suffix = await app.request(`${ORIGIN}${url}`, { headers: { range: 'bytes=-5' } }, f.env);
    expect(suffix.status).toBe(206);
    expect(suffix.headers.get('content-range')).toBe('bytes 195-199/200');

    const past = await app.request(`${ORIGIN}${url}`, { headers: { range: 'bytes=500-' } }, f.env);
    expect(past.status).toBe(416);
    expect(past.headers.get('content-range')).toBe('bytes */200');

    // Another clip's sig on this clip's id, and this clip's sig for the poster kind.
    const sigOf = (u: string) => new URL(u, ORIGIN).searchParams;
    const swapped = `/api/beta/media/${id}/video?${sigOf(otherUrl).toString()}`;
    expect((await app.request(`${ORIGIN}${swapped}`, {}, f.env)).status).toBe(403);
    expect((await app.request(`${ORIGIN}/api/beta/media/${otherId}/video?${sigOf(url).toString()}`, {}, f.env)).status).toBe(403);
    expect((await app.request(`${ORIGIN}/api/beta/media/${id}/poster?${sigOf(url).toString()}`, {}, f.env)).status).toBe(403);
    expect((await app.request(`${ORIGIN}/api/beta/media/${id}/video`, {}, f.env)).status).toBe(403);
    expect((await app.request(`${ORIGIN}/api/beta/media/${id}/video?exp=${sigOf(url).get('exp')}&sig=garbage!!`, {}, f.env)).status).toBe(403);

    vi.setSystemTime(NOW + 4201_000); // past the longest bucketed expiry
    const expired = await app.request(`${ORIGIN}${url}`, {}, f.env);
    expect(expired.status).toBe(403);
    expect(expired.headers.get('cache-control')).toBe('private, no-store');
  });

  it('media urls are stable for a 10 minute bucket and valid for at least an hour', async () => {
    const me = await player('Mat');
    climb('c1');
    const t0 = Math.floor(NOW / 600_000) * 600_000 + 1000; // just after a bucket edge, so the next 9 minutes share one expiry
    vi.setSystemTime(t0);
    await upload(me.cookie, 'c1');
    const first = (await list(me.cookie, 'c1')).clips[0]!.videoUrl;
    const exp = Number(new URL(`${ORIGIN}${first}`).searchParams.get('exp'));
    expect(exp % 600).toBe(0);
    expect(exp * 1000).toBeGreaterThanOrEqual(t0 + 3600_000);
    expect(exp * 1000).toBeLessThan(t0 + 4200_000);
    vi.setSystemTime(t0 + 500_000);
    expect((await list(me.cookie, 'c1')).clips[0]!.videoUrl).toBe(first);
    vi.setSystemTime(t0 + 3599_000);
    expect((await app.request(`${ORIGIN}${first}`, {}, f.env)).status).toBe(200);
  });

  it('replacing or deleting a clip drops the reports and holds on the old one', async () => {
    const me = await player('Mat');
    const other = await player('Lena');
    climb('c1');
    const reported = (id: string) => {
      f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('r-${id}', '${other.id}', 'clip', '${id}', 'other', ${NOW})`);
      f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('clip', '${id}', ${NOW})`);
    };
    const left = () => f.db.prepare("select (select count(*) from reports) + (select count(*) from moderation_holds) n").get();
    const first = await upload(me.cookie, 'c1');
    reported(first);
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('r-keep', '${other.id}', 'player', '${me.id}', 'other', ${NOW})`);
    expect(left()).toEqual({ n: 3 });
    const second = await upload(me.cookie, 'c1', 'try');
    expect(left()).toEqual({ n: 1 }); // only the report on the player is left
    reported(second);
    expect((await call('DELETE', `/api/beta/clips/${second}`, me.cookie)).status).toBe(200);
    expect(left()).toEqual({ n: 1 });
  });

  it('media: a missing row or object is 404', async () => {
    const me = await player('Mat');
    climb('c1');
    const id = await upload(me.cookie, 'c1');
    const url = (await list(me.cookie, 'c1')).clips[0]!.videoUrl;
    f.r2.delete(`beta/${id}.mp4`);
    const missing = await app.request(`${ORIGIN}${url}`, {}, f.env);
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe('private, no-store');
    f.db.exec('delete from beta_clips');
    expect((await app.request(`${ORIGIN}${url}`, {}, f.env)).status).toBe(404);
  });

  it('lists own clip first, then newest; names follow holds and private names', async () => {
    const me = await player('Mat');
    const a = await player('Lena');
    const b = await player('Jo');
    climb('c1');
    await upload(a.cookie, 'c1');
    vi.setSystemTime(NOW + 1000);
    await upload(b.cookie, 'c1', 'try');
    vi.setSystemTime(NOW + 2000);
    await upload(me.cookie, 'c1');
    vi.setSystemTime(NOW + 3000);
    expect((await list(me.cookie, 'c1')).clips.map((c) => [c.name, c.own])).toEqual([['Mat', true], ['Jo', false], ['Lena', false]]);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', '${a.id}', ${NOW})`);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    expect((await list(me.cookie, 'c1')).clips.map((c) => c.name)).toEqual(['Mat', 'A climber', 'A climber']);
  });

  it('blocked either way hides clips in list and counts', async () => {
    const me = await player('Mat');
    const blockedByMe = await player('Lena');
    const blocksMe = await player('Jo');
    const fine = await player('Ana');
    climb('c1');
    for (const p of [blockedByMe, blocksMe, fine]) await upload(p.cookie, 'c1');
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${me.id}', '${blockedByMe.id}', ${NOW}), ('${blocksMe.id}', '${me.id}', ${NOW})`);
    expect((await list(me.cookie, 'c1')).clips.map((c) => c.userId)).toEqual([fine.id]);
    expect(await counts(me.cookie, ['c1'])).toEqual({ enabled: true, counts: { c1: 1 } });
    // Each blocked climber still sees the clips that don't involve the block.
    expect((await list(blocksMe.cookie, 'c1')).clips.map((c) => c.userId).sort()).toEqual([blocksMe.id, blockedByMe.id, fine.id].sort());
  });

  it("deleted or suspended climber's clip hidden", async () => {
    const me = await player('Mat');
    const gone = await player('Lena');
    const sus = await player('Jo');
    const back = await player('Ana');
    climb('c1');
    for (const p of [gone, sus, back]) await upload(p.cookie, 'c1');
    f.db.exec(`update players set deleted_at = ${NOW} where id = '${gone.id}'`);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${sus.id}'`);
    f.db.exec(`update players set suspended_until = ${NOW - 1} where id = '${back.id}'`);
    expect((await list(me.cookie, 'c1')).clips.map((c) => c.userId)).toEqual([back.id]);
    expect(await counts(me.cookie, ['c1'])).toEqual({ enabled: true, counts: { c1: 1 } });
    // A suspended climber still sees their own clip; only others lose it.
    expect((await list(sus.cookie, 'c1')).clips.map((c) => [c.userId, c.own])).toEqual([[sus.id, true], [back.id, false]]);
    expect(await counts(sus.cookie, ['c1'])).toEqual({ enabled: true, counts: { c1: 2 } });
  });

  it('delete: owner only, removes row and objects', async () => {
    const me = await player('Mat');
    const other = await player('Lena');
    climb('c1');
    const id = await upload(me.cookie, 'c1');
    await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg' });
    expect((await call('DELETE', `/api/beta/clips/${id}`, other.cookie)).status).toBe(404);
    expect(rows()).toHaveLength(1);
    expect(f.r2.size).toBe(2);
    const res = await call('DELETE', `/api/beta/clips/${id}`, me.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(rows()).toEqual([]);
    expect(f.r2.size).toBe(0);
  });

  it('counts: over 100 ids 400; only non-zero', async () => {
    const me = await player('Mat');
    const other = await player('Lena');
    for (const id of ['c1', 'c2', 'c3']) climb(id);
    await upload(me.cookie, 'c1');
    await upload(other.cookie, 'c1');
    await upload(other.cookie, 'c2');
    expect(await counts(me.cookie, ['c1', 'c2', 'c3'])).toEqual({ enabled: true, counts: { c1: 2, c2: 1 } });
    const many = Array.from({ length: 100 }, (_, i) => `x${i}`);
    expect(await counts(me.cookie, [...many.slice(0, 99), 'c1'])).toEqual({ enabled: true, counts: { c1: 2 } });
    const res = await call('GET', `/api/beta/counts?climbs=${[...many, 'c1'].join(',')}`, me.cookie);
    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('sweep deletes clips 30 days after removal, keeps 29-day ones', async () => {
    const me = await player('Mat');
    climb('live');
    const liveId = await upload(me.cookie, 'live');
    climb('old', NOW - 30 * DAY);
    climb('recent', NOW - 29 * DAY);
    // Clips on climbs removed after they were uploaded: write them directly.
    const oldId = 'k-old';
    f.db.exec(`insert into beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at) values
      ('${oldId}', '${me.id}', 'old', 'sst', 'send', 1, 1, 'video/mp4', 1, ${NOW}), ('k-recent', '${me.id}', 'recent', 'sst', 'send', 1, 1, 'video/mp4', 0, ${NOW})`);
    for (const key of [`beta/${oldId}.mp4`, `beta/${oldId}.jpg`, 'beta/k-recent.mp4']) f.r2.set(key, { bytes: new Uint8Array(1), contentType: 'x' });
    expect(await sweepBeta(f.env, NOW)).toEqual({ swept: 1 });
    expect(rows().map((r) => (r as { climb_id: string }).climb_id).sort()).toEqual(['live', 'recent']);
    expect([...f.r2.keys()].some((k) => k.includes(oldId))).toBe(false);
    expect([...f.r2.keys()].sort()).toEqual(['beta/k-recent.mp4', `beta/${liveId}.mp4`].sort());
    expect(await sweepBeta(f.env, NOW)).toEqual({ swept: 0 });
    expect(await sweepBeta(fixture({ beta: false }).env, NOW)).toEqual({ swept: 0 });
  });

  it('sweep goes on past a clip whose objects will not delete', async () => {
    const me = await player('Mat');
    for (const n of [0, 1]) {
      climb(`g${n}`, NOW - 31 * DAY);
      f.db.exec(`insert into beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at)
        values ('k${n}', '${me.id}', 'g${n}', 'sst', 'send', 1, 1, 'video/mp4', 0, ${NOW})`);
    }
    const bucket = f.env.BETA!;
    const del = bucket.delete.bind(bucket);
    vi.spyOn(bucket, 'delete').mockImplementation(async (keys) => {
      if ([keys].flat().some((k) => k.includes('k0'))) throw new Error('r2 down');
      return del(keys);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await sweepBeta(f.env, NOW)).toEqual({ swept: 1 });
    expect(rows().map((r) => (r as { id: string }).id)).toEqual(['k0']);
    vi.restoreAllMocks();
  });

  it('sweep takes at most 50 a run', async () => {
    const me = await player('Mat');
    for (let n = 0; n < 52; n++) {
      climb(`g${n}`, NOW - 31 * DAY);
      f.db.exec(`insert into beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at)
        values ('k${n}', '${me.id}', 'g${n}', 'sst', 'send', 1, 1, 'video/mp4', 0, ${NOW})`);
    }
    expect(await sweepBeta(f.env, NOW)).toEqual({ swept: 50 });
    expect(await sweepBeta(f.env, NOW)).toEqual({ swept: 2 });
  });

  it('poster: a suspended climber is refused, and a poster for a replaced clip is not left behind', async () => {
    const me = await player('Mat');
    climb('c1');
    const id = await upload(me.cookie, 'c1');
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${me.id}'`);
    expect((await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg' })).status).toBe(403);
    expect(f.r2.has(`beta/${id}.jpg`)).toBe(false);
    f.db.exec(`update players set suspended_until = null where id = '${me.id}'`);
    // The clip goes between the ownership check and the update: the poster just written is removed again.
    const realPrepare = f.env.DB.prepare.bind(f.env.DB);
    let raced = false;
    (f.env.DB as { prepare: unknown }).prepare = (sql: string) => {
      if (sql.startsWith('UPDATE beta_clips SET has_poster') && !raced) {
        raced = true;
        f.db.exec('delete from beta_clips');
      }
      return realPrepare(sql);
    };
    const res = await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg' });
    expect(res.status).toBe(404);
    expect(f.r2.has(`beta/${id}.jpg`)).toBe(false);
  });

  it('an empty body is 400 empty, for upload and poster', async () => {
    const me = await player('Mat');
    climb('c1');
    const empty = new Uint8Array(0);
    const up = await putRaw('/api/beta/climbs/c1?kind=send', me.cookie, { type: 'video/mp4', bytes: empty });
    expect(up.status).toBe(400);
    expect(await up.json()).toEqual({ error: 'empty' });
    expect(rows()).toEqual([]);
    expect(f.r2.size).toBe(0);
    const id = await upload(me.cookie, 'c1');
    const poster = await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg', bytes: empty });
    expect(poster.status).toBe(400);
    expect(await poster.json()).toEqual({ error: 'empty' });
    expect(f.r2.has(`beta/${id}.jpg`)).toBe(false);
  });

  it('delete is 503 disabled without the bucket and keeps the row', async () => {
    const me = await player('Mat');
    climb('c1');
    const id = await upload(me.cookie, 'c1');
    delete (f.env as { BETA?: unknown }).BETA;
    const res = await call('DELETE', `/api/beta/clips/${id}`, me.cookie);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'disabled' });
    expect(rows()).toHaveLength(1);
  });

  it("a signed link stops playing once the clip is held, except the owner's own", async () => {
    const me = await player('Mat');
    const viewer = await player('Lena');
    climb('c1');
    const id = await upload(me.cookie, 'c1');
    expect((await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg' })).status).toBe(200);
    const seen = (await list(viewer.cookie, 'c1')).clips[0]!;
    const own = (await list(me.cookie, 'c1')).clips[0]!;
    const status = async (url: string | null) => (await app.request(`${ORIGIN}${url}`, {}, f.env)).status;
    expect(await status(seen.videoUrl)).toBe(200);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('clip', '${id}', ${NOW})`);
    expect(await status(seen.videoUrl)).toBe(404);
    expect(await status(seen.posterUrl)).toBe(404);
    expect(await status(own.videoUrl)).toBe(200);
    expect(await status(own.posterUrl)).toBe(200);
    expect(await status(seen.videoUrl!.replace('&sig=', '&review=1&sig='))).toBe(403); // the flag is signed
  });

  it('media responses carry Content-Security-Policy: sandbox', async () => {
    const me = await player('Mat');
    climb('c1');
    await upload(me.cookie, 'c1');
    const url = (await list(me.cookie, 'c1')).clips[0]!.videoUrl;
    expect((await app.request(`${ORIGIN}${url}`, {}, f.env)).headers.get('content-security-policy')).toBe('sandbox');
    expect((await app.request(`${ORIGIN}${url}`, { headers: { range: 'bytes=0-1' } }, f.env)).headers.get('content-security-policy')).toBe('sandbox');
  });

  it('uploads are capped at 10 an hour per player, counting replacements, before any bytes are stored', async () => {
    const me = await player('Mat');
    climb('c1');
    for (let i = 0; i < 10; i++) await upload(me.cookie, 'c1');
    const res = await putRaw('/api/beta/climbs/c1?kind=send&durationMs=1000', me.cookie, { type: 'video/mp4' });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(f.r2.size).toBe(1); // only the live clip's video
    vi.setSystemTime(NOW + 3_600_001);
    await upload(me.cookie, 'c1');
  });

  it('posters are capped at 10 an hour per player', async () => {
    const me = await player('Mat');
    climb('c1');
    const id = await upload(me.cookie, 'c1');
    for (let i = 0; i < 10; i++) expect((await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg' })).status).toBe(200);
    expect((await putRaw(`/api/beta/clips/${id}/poster`, me.cookie, { type: 'image/jpeg' })).status).toBe(429);
  });

  it("a player's clips may hold at most BETA_MAX_TOTAL_BYTES in all; a replacement counts only the new clip", async () => {
    const me = await player('Mat');
    climb('c1');
    climb('c2');
    f.db.exec(`insert into beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at)
      values ('old', '${me.id}', 'c1', 'sst', 'send', 1000, ${BETA_MAX_TOTAL_BYTES - 5}, 'video/mp4', 0, ${NOW})`);
    const res = await putRaw('/api/beta/climbs/c2?kind=send&durationMs=1000', me.cookie, { type: 'video/mp4' });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'over_quota' });
    expect(f.r2.size).toBe(0);
    await upload(me.cookie, 'c1'); // replacing the big clip frees its bytes
  });
});
