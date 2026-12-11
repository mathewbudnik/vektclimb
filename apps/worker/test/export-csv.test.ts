// GET /api/me/export/ascents.csv: the player's own live ascents as a spreadsheet file (K13).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { app } from '../src/index';
import { ASCENTS_CSV_HEADER, ascentCsvRows, PAGE_SQL } from '../src/routes/export';
import { fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 10, 26, 18);
const ORIGIN = 'http://localhost';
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

const call = (cookie?: string) =>
  app.request(`${ORIGIN}/api/me/export/ascents.csv`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.8.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const climb = () => {
  const n = ++seq;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('c${n}', 's1', ${n}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
  return `c${n}`;
};

type SendOpts = { climbId?: string; at?: number; loggedAt?: number; flash?: boolean; repeat?: boolean; tries?: number | null; note?: string | null };
const send = (user: string, o: SendOpts = {}) => {
  const n = ++seq;
  const climbId = o.climbId ?? climb();
  const at = o.at ?? NOW - HOUR;
  const note = o.note === undefined || o.note === null ? 'null' : `'${o.note.replace(/'/g, "''")}'`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tries_before, note, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('a${n}', 'ca${n}', '${user}', '${climbId}', 's1', 'w1', 'sst', 'vekt', ${o.flash ? 1 : 0}, ${o.repeat ? 1 : 0}, ${o.tries ?? 'null'}, ${note}, 'CORE', ${o.loggedAt ?? at}, ${at}, 'verified', 1)`);
  return { id: `a${n}`, climbId };
};

/** RFC 4180 reader: quoted cells with doubled quotes, commas and line breaks. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const bodyOf = async (res: Response) => new TextDecoder().decode(await res.arrayBuffer()).replace(/^﻿/, '');
const rowsOf = async (cookie: string) => parseCsv(await bodyOf(await call(cookie))).slice(1);
const COL = Object.fromEntries(['date', 'time', 'gym', 'wall', 'climb', 'grade', 'result', 'try', 'note', 'stars', 'grade_feel'].map((k, i) => [k, i])) as Record<string, number>;

describe('ascents csv', () => {
  it('signed out gets 401', async () => {
    expect((await call()).status).toBe(401);
  });

  it('is a dated, uncached, BOM-led download with the plain header', async () => {
    const me = await player('Mat');
    const res = await call(me.cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="vekt-ascents-2026-11-26.csv"');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('x-vekt-capped')).toBeNull();
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes.slice(3));
    expect(text.split('\r\n')[0]).toBe('date,time,gym,wall,climb,grade,result,try,note,stars,grade_feel');
    expect(ASCENTS_CSV_HEADER.join(',')).toBe('date,time,gym,wall,climb,grade,result,try,note,stars,grade_feel');
  });

  it('has one row per send and repeat, oldest first', async () => {
    const me = await player('Mat');
    const first = send(me.id, { at: NOW - 3 * HOUR, tries: 3 });
    send(me.id, { at: NOW - 2 * HOUR, flash: true });
    send(me.id, { climbId: first.climbId, at: NOW - HOUR, repeat: true });
    const rows = await rowsOf(me.cookie);
    expect(rows.map((r) => r[COL.result!])).toEqual(['Send', 'Flash', 'Repeat']);
    expect(rows.map((r) => r[COL.try!])).toEqual(['4', '1', '']);
    expect(rows[0]!.slice(COL.gym, COL.grade! + 1)).toEqual(['Silver Street', rows[0]![COL.wall!], 'Purple', 'V4']);
    expect(rows[0]![COL.wall!]).not.toBe('');
  });

  it("leaves out another player's sends, notes and ratings", async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    const mine = send(me.id, { note: 'mine' });
    send(other.id, { climbId: mine.climbId, note: 'zed secret' });
    f.db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${other.id}', '${mine.climbId}', 1, 1, ${NOW}, ${NOW})`);
    const res = await call(me.cookie);
    const body = await bodyOf(res);
    const rows = parseCsv(body).slice(1);
    expect(rows).toHaveLength(1);
    expect(body).not.toContain('zed secret');
    expect(rows[0]![COL.stars!]).toBe('');
  });

  it('drops a voided send, and a repeat whose unique send was voided reads as a send', async () => {
    const me = await player('Mat');
    const uniq = send(me.id, { at: NOW - 3 * HOUR, tries: 2 });
    send(me.id, { climbId: uniq.climbId, at: NOW - HOUR, repeat: true });
    const gone = send(me.id, { at: NOW - 2 * HOUR });
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${gone.id}', '${me.id}', 'cg', ${NOW})`);
    expect((await rowsOf(me.cookie)).map((r) => r[COL.result!])).toEqual(['Send', 'Repeat']);
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${uniq.id}', '${me.id}', 'cu', ${NOW})`);
    const rows = await rowsOf(me.cookie);
    expect(rows.map((r) => r[COL.result!])).toEqual(['Send']);
    expect(rows[0]![COL.try!]).toBe('');
  });

  it('dates on the gym clock, and leaves the time blank when back-dated', async () => {
    const me = await player('Mat');
    const late = Date.UTC(2026, 10, 26, 5, 30); // 23:30 on the 25th in Houston
    send(me.id, { at: late });
    const noonTwoDaysBack = Date.UTC(2026, 10, 24, 18); // 12:00 Houston
    send(me.id, { at: noonTwoDaysBack, loggedAt: NOW });
    const rows = await rowsOf(me.cookie);
    expect(rows.map((r) => [r[COL.date!], r[COL.time!]])).toEqual([['2026-11-24', ''], ['2026-11-25', '23:30']]);
  });

  it('has stars and how the grade felt, the same on a repeat', async () => {
    const me = await player('Mat');
    const a = send(me.id, { at: NOW - 3 * HOUR });
    send(me.id, { climbId: a.climbId, at: NOW - 2 * HOUR, repeat: true });
    send(me.id, { at: NOW - HOUR });
    f.db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${me.id}', '${a.climbId}', 4, -1, ${NOW}, ${NOW})`);
    const rows = await rowsOf(me.cookie);
    expect(rows.map((r) => [r[COL.stars!], r[COL.grade_feel!]])).toEqual([['4', 'Softer'], ['4', 'Softer'], ['', '']]);
  });

  it('quotes notes safely and guards formulas', async () => {
    const me = await player('Mat');
    const plain = ['a, b', 'say "hi"', 'line1\nline2'];
    plain.forEach((note, i) => send(me.id, { at: NOW - (20 - i) * HOUR, note }));
    const rows = await rowsOf(me.cookie);
    expect(rows.map((r) => r.length)).toEqual([11, 11, 11]);
    expect(rows.map((r) => r[COL.note!])).toEqual(plain);
    for (const [i, note] of ['=1+1', '+1', '-1', '@A1', '\tx', '\rx'].entries()) {
      const g = await player(`G${i}`);
      send(g.id, { note });
      expect(await bodyOf(await call(g.cookie))).toContain(`'${note}`);
    }
  });

  it('has no game words', async () => {
    const me = await player('Mat');
    send(me.id, { note: 'felt good', flash: true });
    const body = (await bodyOf(await call(me.cookie))).toLowerCase();
    for (const w of ['xp', 'territory', 'counts', 'tier', 'geo']) expect(body).not.toContain(w);
  });

  it('pages in exact (effective_at, id) order across page boundaries, and reports the cap', async () => {
    const me = await player('Mat');
    const same = NOW - 2 * HOUR;
    // Ties on effective_at must fall back to the id; note = id so the order can be read back.
    const sent = [NOW - 5 * HOUR, same, same, same, same, NOW - HOUR, NOW - 3 * HOUR, same, same, same, same].map((at) => {
      const s = send(me.id, { at });
      f.db.exec(`update ascents set note = '${s.id}' where id = '${s.id}'`);
      return { id: s.id, at };
    });
    const expected = [...sent].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1)).map((x) => x.id);
    for (const page of [1, 2, 3, 4, 100]) {
      const all = await ascentCsvRows(f.env.DB, me.id, { page, max: 100 });
      expect(all.capped).toBe(false);
      expect(all.rows.map((r) => r[COL.note!])).toEqual(expected);
    }
    const capped = await ascentCsvRows(f.env.DB, me.id, { page: 2, max: 3 });
    expect(capped.rows.map((r) => r[COL.note!])).toEqual(expected.slice(0, 3));
    expect(capped.capped).toBe(true);
    const exact = await ascentCsvRows(f.env.DB, me.id, { page: 4, max: 11 });
    expect(exact.rows).toHaveLength(11);
    expect(exact.capped).toBe(false);
    expect((await call(me.cookie)).headers.get('x-vekt-capped')).toBeNull();
  });

  it('keeps a note that already starts with an apostrophe as it is', async () => {
    const me = await player('Mat');
    send(me.id, { note: "'quoted" });
    const body = await bodyOf(await call(me.cookie));
    expect(body).toContain(",'quoted,");
    expect(body).not.toContain("''quoted");
  });

  it('plans the page query as an index range, sorting only ties on id', () => {
    const plan = (f.db.prepare(`explain query plan ${PAGE_SQL.replace(/\?4/, '5').replace(/\?1/g, "'u'").replace(/\?2/g, '-1').replace(/\?3/g, "''")}`).all() as { detail: string }[]).map((r) => r.detail).join('\n');
    expect(plan).toContain('ascents_user_idx');
    expect(plan).toContain('effective_at>?'); // the range is bounded by the cursor
    expect(plan).not.toMatch(/TEMP B-TREE FOR ORDER BY/); // only the tie-break (LAST TERM) sorts
  });

  it('the cron drops export_requests rows older than a day and keeps newer ones', async () => {
    f.db.exec(`insert into export_requests (user_id, at) values ('u', ${NOW - 25 * HOUR}), ('u', ${NOW - 23 * HOUR})`);
    await worker.scheduled!({ cron: '*/10 * * * *', scheduledTime: NOW } as ScheduledController, f.env, {} as ExecutionContext);
    expect((f.db.prepare('select at from export_requests').all() as { at: number }[]).map((r) => r.at)).toEqual([NOW - 23 * HOUR]);
  });

  it('allows 10 an hour, then 429, and recovers', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    for (let i = 0; i < 10; i++) expect((await call(me.cookie)).status).toBe(200);
    const res = await call(me.cookie);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect((await call(other.cookie)).status).toBe(200);
    vi.setSystemTime(NOW + 61 * 60_000);
    expect((await call(me.cookie)).status).toBe(200);
  });

  it('still serves a suspended player', async () => {
    const me = await player('Mat');
    f.db.exec(`update players set suspended_until = ${NOW + 24 * HOUR} where id = '${me.id}'`);
    expect((await call(me.cookie)).status).toBe(200);
  });
});
