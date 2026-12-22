// K24: CSV import of a past logbook. POST /api/me/imports/preview, POST /api/me/imports, GET and DELETE, and the two readers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_MAX_BYTES, ImportListSchema, ImportPreviewSchema, ImportResultSchema, SessionsSchema } from '@vekt/shared';
import { app } from '../src/index';
import { commitRows } from '../src/routes/imports';
import { fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 10, 26, 18); // Thu 26 Nov 2026, 12:00 Chicago
const ORIGIN = 'http://localhost';
const HEADER = 'date,grade,result,stars,note';
const TEMPLATE = `${HEADER}\n2024-03-15,V4,flash,4,Crimpy arete\n2024-03-15,V5,send,,\n2024-03-22,V3,,,\n`;
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 30 * 24 * HOUR})`);
});
afterEach(() => vi.useRealTimers());

type P = { cookie: string; id: string };
async function player(name: string): Promise<P> {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.9.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

type Opts = { cookie?: string; origin?: string | null; headers?: Record<string, string>; env?: typeof f.env };
const call = (method: string, path: string, body?: BodyInit, o: Opts = {}) =>
  app.request(`${ORIGIN}${path}`, {
    method,
    headers: {
      ...(o.origin === null ? {} : { origin: o.origin ?? ORIGIN }),
      'cf-connecting-ip': `10.9.0.${++ip}`,
      ...(o.cookie ? { cookie: o.cookie } : {}),
      ...o.headers,
    },
    body,
    ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
  } as RequestInit, o.env ?? f.env);
const preview = (p: P, body: BodyInit) => call('POST', '/api/me/imports/preview', body, { cookie: p.cookie });
const commit = (p: P, body: BodyInit) => call('POST', '/api/me/imports', body, { cookie: p.cookie });
const count = (table: string, where = '') => (f.db.prepare(`select count(*) n from ${table} ${where}`).get() as { n: number }).n;
const json = async (res: Response) => (await res.json()) as Record<string, unknown>;

/** `n` valid rows: one per (day, grade) pair, so none share a key. */
const bigFile = (n: number, extra: string[] = []) => {
  const rows = Array.from({ length: n }, (_, i) => `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((Math.floor(i / 12) % 28) + 1).padStart(2, '0')},V${i % 8},send,,`);
  return [HEADER, ...rows, ...extra].join('\n');
};

describe('access', () => {
  it('refuses signed-out callers, a missing or foreign origin, and suspended players', async () => {
    const me = await player('Me');
    for (const path of ['/api/me/imports/preview', '/api/me/imports']) {
      const out = await call('POST', path, TEMPLATE);
      expect(out.status).toBe(401);
      expect(out.headers.get('cache-control')).toBe('private, no-store');
      expect((await call('POST', path, TEMPLATE, { cookie: me.cookie, origin: null })).status).toBe(403);
      const foreign = await call('POST', path, TEMPLATE, { cookie: me.cookie, origin: 'https://evil.example' });
      expect(foreign.status).toBe(403);
      expect(await json(foreign)).toEqual({ error: 'bad_origin' });
    }
    expect((await call('GET', '/api/me/imports')).status).toBe(401);
    expect((await call('DELETE', '/api/me/imports/x', undefined, { cookie: me.cookie, origin: 'https://evil.example' })).status).toBe(403);

    f.db.exec(`update players set suspended_until = ${NOW + 24 * HOUR} where id = '${me.id}'`);
    for (const fn of [preview, commit]) {
      const res = await fn(me, TEMPLATE);
      expect(res.status).toBe(403);
      expect(await json(res)).toEqual({ error: 'suspended' });
    }
    expect(count('imported_sends')).toBe(0);
  });
});

describe('template commit', () => {
  it('adds the three rows to the pyramid and the sessions list, and leaves bests alone', async () => {
    const me = await player('Me');
    const before = (await (await call('GET', '/api/me/progress', undefined, { cookie: me.cookie })).json()) as { pyramid: { all: { sends: number } }; bests: unknown };
    const pv = ImportPreviewSchema.parse(await (await preview(me, TEMPLATE)).json());
    expect(pv).toMatchObject({ toAdd: 3, alreadyImported: 0, errorCount: 0 });
    expect(pv.sample).toHaveLength(3);
    expect(count('imported_sends')).toBe(0);

    const res = await commit(me, TEMPLATE);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const out = ImportResultSchema.parse(await res.json());
    expect(out).toMatchObject({ added: 3, skipped: 0 });
    expect(f.db.prepare('select rows_added, rows_skipped from logbook_imports where id = ?').get(out.id)).toEqual({ rows_added: 3, rows_skipped: 0 });

    const progress = (await (await call('GET', '/api/me/progress', undefined, { cookie: me.cookie })).json()) as {
      pyramid: { all: { sends: number; flashes: number; hardest: number; rows: { grade: number; sends: number; flashes: number }[] } };
      bests: { hardestSend: unknown };
    };
    expect(before.pyramid.all.sends).toBe(0);
    expect(progress.pyramid.all).toMatchObject({ sends: 3, flashes: 1, hardest: 5 });
    expect(progress.pyramid.all.rows.find((r) => r.grade === 4)).toEqual({ grade: 4, sends: 1, flashes: 1 });
    expect(progress.pyramid.all.rows.find((r) => r.grade === 5)).toMatchObject({ sends: 1 });
    expect(progress.pyramid.all.rows.find((r) => r.grade === 3)).toMatchObject({ sends: 1 });
    expect(progress.bests).toEqual(before.bests);
    expect(progress.bests.hardestSend).toBeNull();

    const sessions = SessionsSchema.parse(await (await call('GET', '/api/me/sessions', undefined, { cookie: me.cookie })).json());
    expect(sessions.imported?.map((d) => d.day)).toEqual(['2024-03-22', '2024-03-15']);
    const day = sessions.imported![1]!;
    expect(day).toMatchObject({ sends: 2, flashes: 1, hardest: 'V5' });
    expect(day.climbs).toHaveLength(2);
    expect(day.climbs.find((k) => k.note === 'Crimpy arete')).toMatchObject({ stars: 4, grade: 'V4', flash: true });
    expect(sessions.importedMoreDays).toBe(0);
  });

  it('leaves `imported` out of sessions when the player has none', async () => {
    const me = await player('Me');
    const body = (await (await call('GET', '/api/me/sessions', undefined, { cookie: me.cookie })).json()) as Record<string, unknown>;
    expect('imported' in body).toBe(false);
    expect('importedMoreDays' in body).toBe(false);
  });

  it('lists imports newest first and hides removed ones', async () => {
    const me = await player('Me');
    const a = ImportResultSchema.parse(await (await commit(me, TEMPLATE)).json());
    vi.setSystemTime(NOW + HOUR);
    const b = ImportResultSchema.parse(await (await commit(me, `${HEADER}\n2024-05-01,V2,,,\n`)).json());
    const list = ImportListSchema.parse(await (await call('GET', '/api/me/imports', undefined, { cookie: me.cookie })).json());
    expect(list.imports.map((i) => i.id)).toEqual([b.id, a.id]);
    expect(list.imports[1]).toMatchObject({ added: 3, at: NOW });
    await call('DELETE', `/api/me/imports/${a.id}`, undefined, { cookie: me.cookie });
    const after = ImportListSchema.parse(await (await call('GET', '/api/me/imports', undefined, { cookie: me.cookie })).json());
    expect(after.imports.map((i) => i.id)).toEqual([b.id]);
  });
});

describe('hostile files', () => {
  let me: P;
  beforeEach(async () => {
    me = await player('Me');
  });
  const refused = async (body: BodyInit, status: number, error: string) => {
    for (const fn of [preview, commit]) {
      const res = await fn(me, body);
      expect(res.status).toBe(status);
      expect((await json(res)).error).toBe(error);
    }
    expect(count('imported_sends')).toBe(0);
    expect(count('logbook_imports')).toBe(0);
  };

  it('refuses 300 KB with 413, even when Content-Length says 10', async () => {
    const big = `${HEADER}\n${'2024-03-15,V4,,,x\n'.repeat(20_000)}`;
    expect(big.length).toBeGreaterThan(IMPORT_MAX_BYTES);
    await refused(big, 413, 'too_large');
    const lying = await call('POST', '/api/me/imports', big, { cookie: me.cookie, headers: { 'content-length': '10' } });
    expect(lying.status).toBe(413);
  });

  it('refuses PNG bytes, UTF-16 and NUL bytes as not text', async () => {
    await refused(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0xfe, 0x00]), 422, 'not_text');
    await refused(new Uint8Array(Buffer.from(TEMPLATE, 'utf16le')), 422, 'not_text');
    await refused(`${HEADER}\n2024-03-15,V4,,,a\u0000b\n`, 422, 'not_text');
  });

  it('refuses a wrong, extended or repeated header', async () => {
    await refused('day,grade\n2024-03-15,V4\n', 422, 'bad_header');
    await refused(`${HEADER},gym\n2024-03-15,V4,,,,sst\n`, 422, 'bad_header');
    await refused('date,time,gym,wall,climb,grade,result,try,note,stars,grade_feel\n2024-03-15,12:00,Silver Street,Wall 1,Red,V4,Send,1,,4,As set\n', 422, 'bad_header');
    await refused('date,grade,grade\n2024-03-15,V4,V4\n', 422, 'bad_header');
  });

  it('refuses empty and header-only files', async () => {
    await refused('', 422, 'empty');
    await refused(`${HEADER}\n`, 422, 'empty');
    await refused(`${HEADER}\n,,,,\n\n`, 422, 'empty');
  });

  it('refuses 5,000 rows as too many rows', async () => {
    await refused(bigFile(5_000), 422, 'too_many_rows');
  });

  it('reports parse errors with the line', async () => {
    const res = await commit(me, `${HEADER}\n2024-03-15,V4,,,ab"c\n`);
    expect(res.status).toBe(422);
    expect(await json(res)).toMatchObject({ error: 'parse', line: 2 });
  });

  it('stores a formula note verbatim and does not count it as an error', async () => {
    const note = '=HYPERLINK("x")';
    const res = await commit(me, `${HEADER}\n2024-03-15,V4,,,"=HYPERLINK(""x"")"\n`);
    expect(res.status).toBe(200);
    expect((f.db.prepare('select note from imported_sends').get() as { note: string }).note).toBe(note);
  });

  it('accepts BOM + CRLF, LF and lone-CR files alike', async () => {
    const rows = ['2024-03-15,V4,flash,4,Crimpy arete', '2024-03-15,V5,send,,'];
    const text = [HEADER, ...rows];
    const shapes = [`﻿${text.join('\r\n')}\r\n`, text.join('\n'), text.join('\r')];
    const got: unknown[] = [];
    for (const [i, s] of shapes.entries()) {
      const other = await player(`Other${i}`);
      const res = await commit(other, s);
      expect(res.status).toBe(200);
      got.push(f.db.prepare('select day, grade_label, flash, stars, note from imported_sends where user_id = ? order by grade_label').all(other.id));
    }
    expect(got[1]).toEqual(got[0]);
    expect(got[2]).toEqual(got[0]);
    expect(got[0]).toHaveLength(2);
  });

  it('reports a file-level failure as 422 with a message', async () => {
    const res = await preview(me, 'day,grade\n2024-03-15,V4\n');
    expect(await json(res)).toMatchObject({ error: 'bad_header', line: 1 });
    expect(typeof (await json(await preview(me, 'day,grade\n2024-03-15,V4\n'))).message).toBe('string');
  });
});

describe('idempotent', () => {
  it('adds nothing the second time, adds only new rows from a longer copy, and re-adds after a removal', async () => {
    const me = await player('Me');
    const file = `${HEADER}\n2024-03-15,V3,,,\n2024-03-15,V3,,,second\n2024-03-16,V4,flash,,\n`;
    const first = ImportResultSchema.parse(await (await commit(me, file)).json());
    expect(first.added).toBe(3);
    expect(count('imported_sends')).toBe(3); // two identical V3 sends on one day both import

    const again = ImportPreviewSchema.parse(await (await preview(me, file)).json());
    expect(again).toMatchObject({ toAdd: 0, alreadyImported: 3 });
    const second = await commit(me, file);
    expect(second.status).toBe(422);
    expect(await json(second)).toMatchObject({ error: 'nothing_to_add' });
    expect(count('imported_sends')).toBe(3);
    expect(count('logbook_imports')).toBe(1);

    const longer = `${file}2024-03-17,V5,,,\n`;
    const grown = ImportResultSchema.parse(await (await commit(me, longer)).json());
    expect(grown).toMatchObject({ added: 1, skipped: 3 });
    expect(count('imported_sends')).toBe(4);

    const removed = await call('DELETE', `/api/me/imports/${first.id}`, undefined, { cookie: me.cookie });
    expect(removed.status).toBe(200);
    expect(await json(removed)).toEqual({ removed: 3 });
    expect(count('imported_sends')).toBe(1);
    const back = ImportResultSchema.parse(await (await commit(me, longer)).json());
    expect(back.added).toBe(3);
    expect(count('imported_sends')).toBe(4);
  });
});

describe('all or nothing', () => {
  it('refuses the whole file for one bad row among 1,999 good ones', async () => {
    const me = await player('Me');
    const res = await commit(me, bigFile(1_999, ['2024-03-15,V99,,,']));
    expect(res.status).toBe(422);
    const out = await json(res);
    expect(out).toMatchObject({ error: 'invalid_rows' });
    expect((out.errors as { line: number }[])[0]!.line).toBe(2_001);
    expect(count('imported_sends')).toBe(0);
    expect(count('logbook_imports')).toBe(0);
    // The hourly count is unused: five more commits still pass.
    for (let i = 0; i < 5; i++) expect((await commit(me, `${HEADER}\n2024-03-1${i},V1,,,\n`)).status).toBe(200);
  });

  it('rolls everything back when a row breaks the table, and writes the 20 first problems only', async () => {
    const me = await player('Me');
    const row = (n: number, g = 3) => ({ id: `r${n}`, day: '2024-03-15', at: NOW - 1000, gradeLabel: `V${g}`, gradeNumeric: g, flash: false, stars: null, note: null, key: `k${n}` });
    await expect(
      commitRows(f.env.DB, me.id, 'imp1', [row(1), row(2), row(3), row(4), row(5, 99)], NOW, { chunk: 2 }),
    ).rejects.toThrow();
    expect(count('imported_sends')).toBe(0);
    expect(count('logbook_imports')).toBe(0);

    const bad = await commit(me, `${HEADER}\n${Array.from({ length: 30 }, () => '2024-03-15,V99,,,').join('\n')}\n`);
    expect(((await json(bad)).errors as unknown[]).length).toBe(20);
  });

  it('commitRows adds rows in chunks and counts the new ones', async () => {
    const me = await player('Me');
    const rows = Array.from({ length: 5 }, (_, n) => ({ id: `r${n}`, day: '2024-03-15', at: NOW - 1000, gradeLabel: 'V3', gradeNumeric: 3, flash: n === 0, stars: n === 0 ? 5 : null, note: n === 1 ? 'a' : null, key: `k${n}` }));
    expect(await commitRows(f.env.DB, me.id, 'imp1', rows, NOW, { chunk: 2 })).toEqual({ added: 5 });
    expect(f.db.prepare('select rows_added from logbook_imports where id = ?').get('imp1')).toEqual({ rows_added: 5 });
  });
});

describe('D1 budget', () => {
  it('commits 2,000 rows in a handful of 64 KB chunk inserts, one batch, and about ten statements', async () => {
    const me = await player('Me');
    const seen: string[] = [];
    let batches = 0;
    const real = f.env.DB;
    const counting = {
      prepare: (sql: string) => (seen.push(sql), real.prepare(sql)),
      batch: (s: never[]) => (batches++, real.batch(s)),
    } as unknown as D1Database;
    const env = { ...f.env, DB: counting };
    // Auth reads sessions through the same binding; count only what the import adds after auth.
    const res = await call('POST', '/api/me/imports', bigFile(2_000), { cookie: me.cookie, env });
    expect(res.status).toBe(200);
    expect(batches).toBe(1);
    const inserts = seen.filter((s) => /INSERT INTO imported_sends/i.test(s)).length;
    expect(inserts).toBeGreaterThanOrEqual(4);
    expect(inserts).toBeLessThanOrEqual(8);
    expect(seen.filter((s) => /INSERT INTO logbook_imports/i.test(s))).toHaveLength(1);
    expect(seen.filter((s) => /json_each/i.test(s) && /INSERT INTO imported_sends/i.test(s)).every((s) => s.length < 2_000)).toBe(true);
    expect(seen.length).toBeLessThanOrEqual(20);
    expect(count('imported_sends')).toBe(2_000);
  });
});

describe('game-free', () => {
  it('changes no game table and no other reader', async () => {
    const me = await player('Me');
    const mate = await player('Mate');
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('a1', 'ca1', '${me.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 0, 0, 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
    f.db.exec(`insert into follows (follower_id, followee_id, created_at) values ('${mate.id}', '${me.id}', ${NOW - 5 * HOUR})`);
    void seq;

    const tables = ['ascents', 'xp_ledger', 'bank_events', 'layer_events', 'player_tiers', 'player_grades', 'push_sent', 'push_throttle'];
    const counts = () => tables.map((t) => count(t));
    const text = async (path: string, cookie: string) => (await call('GET', path, undefined, { cookie })).text();
    const readers = async () => ({
      feed: await text('/api/feed', mate.cookie),
      league: await text('/api/gyms/sst/league', me.cookie),
      climber: await text(`/api/climbers/${me.id}`, mate.cookie),
      weeks: await text('/api/me/weeks', me.cookie),
      inbox: await text('/api/me/inbox', me.cookie),
    });
    const progress = async () => (await (await call('GET', '/api/me/progress', undefined, { cookie: me.cookie })).json()) as Record<string, unknown>;

    const beforeCounts = counts();
    const beforeReaders = await readers();
    const beforeProgress = await progress();

    const today = new Date(NOW).toISOString().slice(0, 10);
    const rows = Array.from({ length: 50 }, (_, i) => `${i < 10 ? today : `2024-0${(i % 9) + 1}-1${i % 9}`},V${(i % 12) + 1},${i % 5 === 0 ? 'flash' : 'send'},,`);
    expect((await commit(me, `${HEADER}\n${rows.join('\n')}\n`)).status).toBe(200);
    expect(count('imported_sends')).toBeGreaterThan(0);

    expect(counts()).toEqual(beforeCounts);
    expect(await readers()).toEqual(beforeReaders);
    const afterProgress = await progress();
    expect(afterProgress.bests).toEqual(beforeProgress.bests);
    expect(afterProgress.currentRun).toEqual(beforeProgress.currentRun);
    expect(afterProgress.pyramid).not.toEqual(beforeProgress.pyramid);
  });
});

describe('limits', () => {
  it('allows five commits an hour, counts removed ones, and frees up after 61 minutes', async () => {
    const me = await player('Me');
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await commit(me, `${HEADER}\n2024-03-0${i + 1},V3,,,\n`);
      expect(res.status).toBe(200);
      ids.push(ImportResultSchema.parse(await res.json()).id);
    }
    const sixth = await commit(me, `${HEADER}\n2024-04-01,V3,,,\n`);
    expect(sixth.status).toBe(429);
    expect(await json(sixth)).toEqual({ error: 'rate_limited' });
    expect(count('imported_sends')).toBe(5);
    expect(count('logbook_imports')).toBe(5);

    await call('DELETE', `/api/me/imports/${ids[0]}`, undefined, { cookie: me.cookie });
    expect((await commit(me, `${HEADER}\n2024-04-01,V3,,,\n`)).status).toBe(429);

    vi.setSystemTime(NOW + 61 * 60_000);
    expect((await commit(me, `${HEADER}\n2024-04-01,V3,,,\n`)).status).toBe(200);
  });

  it('allows 30 previews an hour, then 429 until the hour has passed', async () => {
    const me = await player('Me');
    for (let i = 0; i < 30; i++) expect((await preview(me, TEMPLATE)).status).toBe(200);
    const over = await preview(me, TEMPLATE);
    expect(over.status).toBe(429);
    expect(await json(over)).toEqual({ error: 'rate_limited' });
    vi.setSystemTime(NOW + 61 * 60_000);
    expect((await preview(me, TEMPLATE)).status).toBe(200);
  });

  it('prunes removed, empty import headers older than 30 days', async () => {
    const me = await player('Me');
    f.db.exec(`insert into logbook_imports (id, user_id, created_at, removed_at) values ('old', '${me.id}', ${NOW - 40 * 24 * HOUR}, ${NOW - 31 * 24 * HOUR}), ('new', '${me.id}', ${NOW - 40 * 24 * HOUR}, ${NOW - 2 * 24 * HOUR})`);
    expect((await commit(me, TEMPLATE)).status).toBe(200);
    const ids = (f.db.prepare('select id from logbook_imports where user_id = ? order by id').all(me.id) as { id: string }[]).map((r) => r.id);
    expect(ids).toContain('new');
    expect(ids).not.toContain('old');
  });

  it('refuses a commit past 10,000 imported climbs', async () => {
    const me = await player('Me');
    f.db.exec(`insert into logbook_imports (id, user_id, created_at) values ('seed', '${me.id}', ${NOW - 48 * HOUR})`);
    f.db.exec(`with recursive n(i) as (select 1 union all select i + 1 from n where i < 9999)
      insert into imported_sends (id, import_id, user_id, day, at, grade_label, grade_numeric, flash, row_key, created_at)
      select 's' || i, 'seed', '${me.id}', '2020-01-01', 1, 'V1', 1, 0, 'seedkey' || i, 1 from n`);
    const res = await commit(me, `${HEADER}\n2024-03-15,V4,,,\n2024-03-16,V4,,,\n`);
    expect(res.status).toBe(422);
    expect(await json(res)).toMatchObject({ error: 'import_limit' });
    expect(count('imported_sends')).toBe(9_999);
    expect((await commit(me, `${HEADER}\n2024-03-15,V4,,,\n`)).status).toBe(200);
    expect(count('imported_sends')).toBe(10_000);
  });
});

describe('other players', () => {
  it('cannot remove my import, and never see my rows in their progress', async () => {
    const me = await player('Me');
    const other = await player('Other');
    const mine = ImportResultSchema.parse(await (await commit(me, TEMPLATE)).json());
    const res = await call('DELETE', `/api/me/imports/${mine.id}`, undefined, { cookie: other.cookie });
    expect(res.status).toBe(404);
    expect(count('imported_sends')).toBe(3);
    expect(f.db.prepare('select removed_at from logbook_imports where id = ?').get(mine.id)).toEqual({ removed_at: null });
    const theirs = (await (await call('GET', '/api/me/progress', undefined, { cookie: other.cookie })).json()) as { pyramid: { all: { sends: number } } };
    expect(theirs.pyramid.all.sends).toBe(0);
    expect((await call('DELETE', '/api/me/imports/nope', undefined, { cookie: me.cookie })).status).toBe(404);
    // Removing twice: the second is a 404.
    expect((await call('DELETE', `/api/me/imports/${mine.id}`, undefined, { cookie: me.cookie })).status).toBe(200);
    expect((await call('DELETE', `/api/me/imports/${mine.id}`, undefined, { cookie: me.cookie })).status).toBe(404);
  });
});

describe('export and purge', () => {
  it('puts both tables in the JSON export without user_id, row_key or import_id', async () => {
    const me = await player('Me');
    await commit(me, TEMPLATE);
    const res = await call('GET', '/api/me/export', undefined, { cookie: me.cookie });
    const body = (await res.json()) as { importedSends: Record<string, unknown>[]; logbookImports: Record<string, unknown>[] };
    expect(body.importedSends).toHaveLength(3);
    expect(body.logbookImports).toHaveLength(1);
    const text = JSON.stringify(body.importedSends);
    for (const k of ['user_id', 'userId', 'row_key', 'rowKey', 'import_id', 'importId']) expect(text).not.toContain(`"${k}"`);
    expect(JSON.stringify(body.logbookImports)).not.toContain('user');
  });
});

describe('fix wave', () => {
  const row = (n: number, o: Partial<{ g: number; note: string | null }> = {}) => ({
    id: `r${n}`, day: '2024-03-15', at: NOW - 1000, gradeLabel: 'V3', gradeNumeric: o.g ?? 3, flash: false, stars: null, note: o.note ?? null, key: `k${n}`,
  });

  it("shows a climb dated today in the pyramid before gym noon", async () => {
    vi.setSystemTime(Date.UTC(2026, 10, 26, 15)); // 09:00 Chicago
    const me = await player('Me');
    expect((await commit(me, `${HEADER}\n2026-11-26,V4,flash,,\n`)).status).toBe(200);
    const p = (await (await call('GET', '/api/me/progress', undefined, { cookie: me.cookie })).json()) as { pyramid: { all: { sends: number }; d30: { sends: number } } };
    expect(p.pyramid.all.sends).toBe(1);
    expect(p.pyramid.d30.sends).toBe(1);
  });

  it('splits by a 64 KB JSON budget per statement, and still commits 2,000 empty-note rows', async () => {
    const me = await player('Me');
    const bound: number[] = [];
    const real = f.env.DB;
    const spy = {
      prepare: (sql: string) => {
        const st = real.prepare(sql);
        return /INSERT INTO imported_sends/i.test(sql)
          ? { bind: (...a: unknown[]) => (bound.push(new TextEncoder().encode(String(a[2])).length), st.bind(...a)) }
          : st;
      },
      batch: (x: never[]) => real.batch(x),
    } as unknown as D1Database;
    const rows = Array.from({ length: 500 }, (_, n) => row(n, { note: 'n'.repeat(500) }));
    await commitRows(spy, me.id, 'big', rows, NOW);
    expect(bound.length).toBeGreaterThan(3);
    expect(Math.max(...bound)).toBeLessThanOrEqual(65_536);
    expect(count('imported_sends')).toBe(500);

    const other = await player('Other');
    expect((await commit(other, bigFile(2_000))).status).toBe(200);
    expect(count('imported_sends', `where user_id = '${other.id}'`)).toBe(2_000);
  });

  it('keeps the statement count of a worst-case 256 KB file at 40 or fewer', async () => {
    const me = await player('Me');
    const seen: string[] = [];
    const real = f.env.DB;
    const env = { ...f.env, DB: { prepare: (sql: string) => (seen.push(sql), real.prepare(sql)), batch: (x: never[]) => real.batch(x) } as unknown as D1Database };
    // 2,000 rows, notes padded so the file sits just under the cap. The batch counts as one query on D1; prepares are counted here to stay honest.
    const note = 'x'.repeat(Math.floor((IMPORT_MAX_BYTES - 2_000 * 20) / 2_000));
    const file = `${HEADER}\n${Array.from({ length: 2_000 }, (_, i) => `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((Math.floor(i / 12) % 28) + 1).padStart(2, '0')},V${i % 8},,,${note}`).join('\n')}`;
    expect(new TextEncoder().encode(file).length).toBeLessThanOrEqual(IMPORT_MAX_BYTES);
    expect((await call('POST', '/api/me/imports', file, { cookie: me.cookie, env })).status).toBe(200);
    expect(seen.length).toBeLessThanOrEqual(40);
    expect(count('imported_sends')).toBe(2_000);
  });

  it('stops reading a streamed body at the cap, and still takes a chunked tiny body', async () => {
    const me = await player('Me');
    let pulled = 0;
    const chunk = new TextEncoder().encode('x'.repeat(10_000));
    const big = new ReadableStream<Uint8Array>({
      pull(ctl) {
        pulled += 1;
        if (pulled > 30) return ctl.close();
        ctl.enqueue(chunk);
      },
    });
    const res = await call('POST', '/api/me/imports', big, { cookie: me.cookie, headers: { 'content-type': 'text/csv' } });
    expect(res.status).toBe(413);
    expect(pulled).toBeLessThan(30);

    const tiny = new ReadableStream<Uint8Array>({ start(ctl) { ctl.enqueue(new TextEncoder().encode(`${HEADER}\n2024-03-15,V4,,,\n`)); ctl.close(); } });
    const ok = await call('POST', '/api/me/imports', tiny, { cookie: me.cookie });
    expect(ok.status).toBe(200);
  });

  it('enforces the 10,000 cap inside the batch', async () => {
    const me = await player('Me');
    f.db.exec(`insert into logbook_imports (id, user_id, created_at) values ('seed', '${me.id}', ${NOW - 48 * HOUR})`);
    f.db.exec(`with recursive n(i) as (select 1 union all select i + 1 from n where i < 9999)
      insert into imported_sends (id, import_id, user_id, day, at, grade_label, grade_numeric, flash, row_key, created_at)
      select 's' || i, 'seed', '${me.id}', '2020-01-01', 1, 'V1', 1, 0, 'seedkey' || i, 1 from n`);
    await expect(commitRows(f.env.DB, me.id, 'race', [row(1), row(2)], NOW, { toAdd: 2 })).rejects.toThrow();
    expect(count('imported_sends')).toBe(9_999);
    expect(count('logbook_imports', `where id = 'race'`)).toBe(0);
    expect(await commitRows(f.env.DB, me.id, 'ok', [row(3)], NOW, { toAdd: 1 })).toEqual({ added: 1 });
  });

  it('leaves no empty import when every row was already there', async () => {
    const me = await player('Me');
    await commitRows(f.env.DB, me.id, 'first', [row(1), row(2)], NOW);
    expect(await commitRows(f.env.DB, me.id, 'second', [row(1), row(2)], NOW)).toEqual({ added: 0 });
    expect(count('logbook_imports', `where id = 'second'`)).toBe(0);
    expect(count('logbook_imports')).toBe(1);
  });
});
