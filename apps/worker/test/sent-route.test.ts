// GET /api/me/sent: the live climbs at one gym the player has sent, for the map's "left to send" chips.
import { beforeEach, describe, expect, it } from 'vitest';
import { SentSchema } from '@vekt/shared';
import { app } from '../src/index';
import { addMemorial, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const NOW = Date.UTC(2026, 11, 4, 18);
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW}), ('old', 'w1', 'archived', ${NOW - 1})`);
});

const call = (cookie?: string, gym?: string) =>
  app.request(`${ORIGIN}/api/me/sent${gym ? `?gym=${gym}` : ''}`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.7.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.7.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const climb = (id: string, set = 's1') =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', '${set}', ${++seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
const send = (user: string, climbId: string, o: { set?: string; wall?: string; gym?: string; counts?: boolean; flash?: boolean } = {}) =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('a${++seq}', 'ca${seq}', '${user}', '${climbId}', '${o.set ?? 's1'}', '${o.wall ?? 'w1'}', '${o.gym ?? 'sst'}', 'vekt', ${o.flash ? 1 : 0}, 'CORE', ${NOW}, ${NOW}, 'verified', ${o.counts === false ? 0 : 1})`);
const sentBody = async (cookie: string, gym?: string) => {
  const res = await call(cookie, gym);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return SentSchema.parse(await res.json());
};
const sent = async (cookie: string, gym?: string) => (await sentBody(cookie, gym)).climbIds;

describe('sent route', () => {
  it('signed out gets 401', async () => {
    expect((await call()).status).toBe(401);
  });

  it('an unknown gym is 404', async () => {
    const me = await player('Mat');
    expect((await call(me.cookie, 'nowhere')).status).toBe(404);
  });

  it('is empty before the first send', async () => {
    const me = await player('Mat');
    climb('c1');
    expect(await sent(me.cookie)).toEqual([]);
  });

  it('lists each climb once, yours only, including a send that did not count for territory', async () => {
    const me = await player('Mat');
    const other = await player('Lena');
    for (const id of ['c1', 'c2', 'c3']) climb(id);
    send(me.id, 'c1');
    send(me.id, 'c1'); // a repeat
    send(me.id, 'c2', { counts: false });
    send(other.id, 'c3');
    expect(await sent(me.cookie)).toEqual(['c1', 'c2']);
    expect(await sent(other.cookie)).toEqual(['c3']);
  });

  it('leaves out climbs that are off the wall: an archived set, a climb taken down', async () => {
    const me = await player('Mat');
    climb('live');
    climb('gone');
    climb('stripped', 'old');
    f.db.exec(`update climbs set removed_at = ${NOW} where id = 'gone'`);
    send(me.id, 'live');
    send(me.id, 'gone');
    send(me.id, 'stripped', { set: 'old' });
    expect(await sent(me.cookie)).toEqual(['live']);
  });

  it('answers for the gym asked, and Silver Street when none is named', async () => {
    const me = await player('Mat');
    addMemorial(f.db);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('m1', 'memorial-w1', 'turf', ${NOW})`);
    climb('here');
    climb('there', 'm1');
    send(me.id, 'here');
    send(me.id, 'there', { set: 'm1', wall: 'memorial-w1', gym: 'memorial' });
    expect(await sent(me.cookie)).toEqual(['here']);
    expect(await sent(me.cookie, 'memorial')).toEqual(['there']);
  });

  it('flashedIds lists the sent climbs the player flashed, a subset of climbIds, yours only', async () => {
    const me = await player('Mat');
    const other = await player('Lena');
    for (const id of ['c1', 'c2', 'c3', 'c4']) climb(id);
    send(me.id, 'c1', { flash: true });
    send(me.id, 'c2');
    send(me.id, 'c2'); // a later repeat is not a flash
    send(me.id, 'c4', { flash: true, counts: false }); // an unscored flash is still a flash
    send(other.id, 'c3', { flash: true });
    const mine = await sentBody(me.cookie);
    expect(mine).toEqual({ climbIds: ['c1', 'c2', 'c4'], flashedIds: ['c1', 'c4'] });
    expect(await sentBody(other.cookie)).toEqual({ climbIds: ['c3'], flashedIds: ['c3'] });
  });

  it('a deleted flash no longer marks the climb, and a flash on a taken-down climb is left out', async () => {
    const me = await player('Mat');
    climb('c1'); climb('gone');
    f.db.exec(`update climbs set removed_at = ${NOW} where id = 'gone'`);
    send(me.id, 'gone', { flash: true });
    send(me.id, 'c1', { flash: true });
    const id = (f.db.prepare("select id from ascents where climb_id = 'c1'").get() as { id: string }).id;
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${id}', '${me.id}', 'v1', ${NOW})`);
    send(me.id, 'c1'); // a re-send after the delete, not a flash
    expect(await sentBody(me.cookie)).toEqual({ climbIds: ['c1'], flashedIds: [] });
  });
});
