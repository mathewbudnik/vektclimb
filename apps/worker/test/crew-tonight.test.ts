// GET /api/gyms/:slug/crew-tonight: what the viewer's crew sent today at this gym (gym time), with the feed's crew-view rules.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CrewTonightSchema } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, HOUR, NOW, addMemorial, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
// NOW is 12:00 on 2026-11-18 in Chicago (UTC-6). Local midnight is 06:00 UTC.
const MIDNIGHT = Date.UTC(2026, 10, 18, 6);
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 60 * DAY}), ('old', 'w1', 'archived', ${NOW - 90 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const get = (cookie?: string, slug = 'sst') =>
  app.request(`${ORIGIN}/api/gyms/${slug}/crew-tonight`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) } }, f.env);
const tonight = async (cookie: string, slug?: string) => {
  const res = await get(cookie, slug);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return CrewTonightSchema.parse(await res.json());
};

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.1.${++ip % 250}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.9.2.${++ip % 250}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
type P = Awaited<ReturnType<typeof player>>;

const crew = (...ps: P[]) => {
  f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr${++seq}', 'sst', 'Crux Club', 'code${seq}', '${ps[0]!.id}', 0)`);
  for (const p of ps) f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr${seq}', '${p.id}', 0)`);
};
const climb = (id: string, set = 's1') =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', '${set}', ${++seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
type SendOpts = { at?: number; repeat?: boolean; hold?: number; set?: string; wall?: string; gym?: string };
const send = (user: string, climbId: string, o: SendOpts = {}) => {
  const at = o.at ?? NOW - HOUR;
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, is_repeat, hold_until)
    values ('${id}', 'c${seq}', '${user}', '${climbId}', '${o.set ?? 's1'}', '${o.wall ?? 'w1'}', '${o.gym ?? 'sst'}', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', 1, ${o.repeat ? 1 : 0}, ${o.hold ?? 'null'})`);
  return id;
};
const EMPTY = { climbs: {}, sends: 0, climbers: 0 };

describe('crew-tonight route', () => {
  it('signed out gets 401', async () => {
    expect((await get()).status).toBe(401);
  });

  it('an unknown gym is 404', async () => {
    const me = await player('Mat');
    expect((await get(me.cookie, 'nowhere')).status).toBe(404);
  });

  it('a viewer with no crew gets an empty result, not an error', async () => {
    const me = await player('Mat');
    climb('c1');
    send(me.id, 'c1');
    expect(await tonight(me.cookie)).toEqual(EMPTY);
  });

  it('a crew with no sends today is empty', async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    crew(me, bo);
    climb('c1');
    expect(await tonight(me.cookie)).toEqual(EMPTY);
  });

  it('counts the crew and the viewer per climb, and leaves out people outside the crew', async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    const cy = await player('Cy');
    const out = await player('Outsider');
    crew(me, bo, cy);
    for (const id of ['c1', 'c2', 'c3']) climb(id);
    send(me.id, 'c1'); send(bo.id, 'c1'); send(cy.id, 'c2'); send(bo.id, 'c2'); send(bo.id, 'c3');
    send(out.id, 'c1');
    expect(await tonight(me.cookie)).toEqual({ climbs: { c1: 2, c2: 2, c3: 1 }, sends: 5, climbers: 3 });
    // The same crew read from a crewmate's side.
    expect(await tonight(bo.cookie)).toEqual({ climbs: { c1: 2, c2: 2, c3: 1 }, sends: 5, climbers: 3 });
  });

  it("'today' is the gym's calendar day: the last minute of yesterday is out, local midnight is in", async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    crew(me, bo);
    for (const id of ['c1', 'c2', 'c3']) climb(id);
    send(bo.id, 'c1', { at: MIDNIGHT - 60_000 }); // 23:59 yesterday, Chicago
    send(bo.id, 'c2', { at: MIDNIGHT }); // 00:00 today
    send(bo.id, 'c3', { at: NOW - 3 * HOUR });
    expect(await tonight(me.cookie)).toEqual({ climbs: { c2: 1, c3: 1 }, sends: 2, climbers: 1 });
  });

  it("uses the gym's zone, not the viewer's or UTC: 20:00 Chicago is already tomorrow in UTC", async () => {
    vi.setSystemTime(Date.UTC(2026, 10, 19, 2)); // 20:00 on 11-18 Chicago, 02:00 on 11-19 UTC
    const me = await player('Mat');
    const bo = await player('Bo');
    crew(me, bo);
    climb('c1'); climb('c2');
    send(bo.id, 'c1', { at: Date.UTC(2026, 10, 19, 1) }); // 19:00 Chicago, today there
    send(bo.id, 'c2', { at: Date.UTC(2026, 10, 18, 23) }); // 17:00 Chicago, today there
    expect((await tonight(me.cookie)).climbs).toEqual({ c1: 1, c2: 1 });
  });

  it('leaves out deleted sends, held sends, and repeats', async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    crew(me, bo);
    climb('c1');
    const gone = send(bo.id, 'c1');
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${gone}', '${bo.id}', 'v1', ${NOW})`);
    send(bo.id, 'c1', { hold: NOW + HOUR });
    send(bo.id, 'c1', { repeat: true });
    send(bo.id, 'c1');
    expect(await tonight(me.cookie)).toEqual({ climbs: { c1: 1 }, sends: 1, climbers: 1 });
  });

  it('leaves out climbs that are off the wall, and other gyms', async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    crew(me, bo);
    addMemorial(f.db);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('m1', 'memorial-w1', 'turf', ${NOW - DAY})`);
    climb('live'); climb('gone'); climb('stripped', 'old'); climb('there', 'm1');
    f.db.exec(`update climbs set removed_at = ${NOW} where id = 'gone'`);
    send(bo.id, 'live'); send(bo.id, 'gone'); send(bo.id, 'stripped', { set: 'old' });
    send(bo.id, 'there', { set: 'm1', wall: 'memorial-w1', gym: 'memorial' });
    expect((await tonight(me.cookie)).climbs).toEqual({ live: 1 });
    expect((await tonight(me.cookie, 'memorial')).climbs).toEqual({ there: 1 });
  });

  it('leaves out a blocked crewmate, whichever way the block goes', async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    const cy = await player('Cy');
    const di = await player('Di');
    crew(me, bo, cy, di);
    climb('c1');
    send(bo.id, 'c1'); send(cy.id, 'c1'); send(di.id, 'c1');
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${me.id}', '${bo.id}', 0), ('${cy.id}', '${me.id}', 0)`);
    expect(await tonight(me.cookie)).toEqual({ climbs: { c1: 1 }, sends: 1, climbers: 1 });
  });

  it("leaves out a crewmate's private session today, but keeps the viewer's own", async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    const cy = await player('Cy');
    crew(me, bo, cy);
    climb('c1'); climb('c2');
    f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values
      ('${bo.id}', 'sst', '2026-11-18', 1, 0), ('${me.id}', 'sst', '2026-11-18', 1, 0), ('${cy.id}', 'sst', '2026-11-18', 0, 0)`);
    send(bo.id, 'c1'); send(me.id, 'c1'); send(cy.id, 'c2');
    expect(await tonight(me.cookie)).toEqual({ climbs: { c1: 1, c2: 1 }, sends: 2, climbers: 2 });
  });

  it('keeps a crewmate whose name is hidden, and leaves out a deleted account and a game character', async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    const cy = await player('Cy');
    const di = await player('Di');
    crew(me, bo, cy, di);
    climb('c1');
    f.db.exec(`update players set show_name = 0 where id = '${bo.id}'`);
    f.db.exec(`update players set deleted_at = ${NOW} where id = '${cy.id}'`);
    f.db.exec(`update players set is_character = 1 where id = '${di.id}'`);
    send(bo.id, 'c1'); send(cy.id, 'c1'); send(di.id, 'c1');
    expect(await tonight(me.cookie)).toEqual({ climbs: { c1: 1 }, sends: 1, climbers: 1 });
  });

  it('keeps a crewmate with a private account: crew may see it', async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    crew(me, bo);
    climb('c1');
    f.db.exec(`update players set private_account = 1 where id = '${bo.id}'`);
    send(bo.id, 'c1');
    expect(await tonight(me.cookie)).toEqual({ climbs: { c1: 1 }, sends: 1, climbers: 1 });
  });

  it('carries only counts: no ids or names of climbers', async () => {
    const me = await player('Mat');
    const bo = await player('Bo');
    crew(me, bo);
    climb('c1');
    send(bo.id, 'c1');
    const res = await get(me.cookie);
    const text = await res.text();
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['climbers', 'climbs', 'sends']);
    expect(text).not.toContain(bo.id);
    expect(text).not.toContain('Bo');
  });
});
