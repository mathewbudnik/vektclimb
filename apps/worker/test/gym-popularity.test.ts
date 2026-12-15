// GET /api/gyms/:slug/popularity: real sends per live climb over the last 7 days. Public, counts only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GymPopularitySchema } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, HOUR, NOW, addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 60 * DAY}), ('old', 'w1', 'archived', ${NOW - 90 * DAY})`);
  for (const p of ['a', 'b', 'c']) addPlayer(f.db, p);
});
afterEach(() => vi.useRealTimers());

const get = (slug = 'sst') => app.request(`${ORIGIN}/api/gyms/${slug}/popularity`, { headers: { origin: ORIGIN } }, f.env);
const body = async (slug?: string) => {
  const res = await get(slug);
  expect(res.status).toBe(200);
  return GymPopularitySchema.parse(await res.json());
};
const climb = (id: string, set = 's1') =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', '${set}', ${++seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
type SendOpts = { at?: number; logged?: number; repeat?: boolean; hold?: number; set?: string; wall?: string; gym?: string };
const send = (user: string, climbId: string, o: SendOpts = {}) => {
  const at = o.at ?? NOW - HOUR;
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, is_repeat, hold_until)
    values ('${id}', 'c${seq}', '${user}', '${climbId}', '${o.set ?? 's1'}', '${o.wall ?? 'w1'}', '${o.gym ?? 'sst'}', 'vekt', 0, 'CORE', ${o.logged ?? at}, ${at}, 'verified', 1, ${o.repeat ? 1 : 0}, ${o.hold ?? 'null'})`);
  return id;
};

describe('gym popularity route', () => {
  it('an unknown gym is 404 and a malformed slug 400', async () => {
    expect((await get('nowhere')).status).toBe(404);
    expect((await get('Bad Slug!')).status).toBe(400);
  });

  it('an empty gym is an empty map, with the window start as an ISO time', async () => {
    climb('c1');
    expect(await body()).toEqual({ since: new Date(NOW - 7 * DAY).toISOString(), climbs: {} });
  });

  it('is public and cached for 60 seconds', async () => {
    const res = await get();
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
  });

  it('counts sends per climb and leaves out climbs nobody sent', async () => {
    climb('c1'); climb('c2'); climb('c3');
    send('a', 'c1'); send('b', 'c1'); send('c', 'c1'); send('a', 'c2');
    expect((await body()).climbs).toEqual({ c1: 3, c2: 1 });
  });

  it('leaves out sends older than 7 days, by when they were climbed', async () => {
    climb('c1'); climb('c2');
    send('a', 'c1', { at: NOW - 7 * DAY - HOUR });
    send('b', 'c1', { at: NOW - 6 * DAY });
    // Logged just now, climbed eight days ago (a back-dated send): not this week's.
    send('c', 'c2', { at: NOW - 8 * DAY, logged: NOW - HOUR });
    expect((await body()).climbs).toEqual({ c1: 1 });
  });

  it('leaves out deleted sends, held sends, and repeats', async () => {
    climb('c1');
    const gone = send('a', 'c1');
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${gone}', 'a', 'void1', ${NOW})`);
    send('b', 'c1', { hold: NOW + HOUR });
    send('c', 'c1', { repeat: true });
    send('c', 'c1');
    expect((await body()).climbs).toEqual({ c1: 1 });
  });

  it('leaves out deleted accounts and game characters', async () => {
    climb('c1');
    f.db.exec(`update players set deleted_at = ${NOW} where id = 'a'`);
    f.db.exec(`update players set is_character = 1 where id = 'b'`);
    send('a', 'c1'); send('b', 'c1'); send('c', 'c1');
    expect((await body()).climbs).toEqual({ c1: 1 });
  });

  it('leaves out a private session, but not a public day of the same climber', async () => {
    climb('c1');
    // NOW is 12:00 Chicago on 2026-11-18.
    f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('a', 'sst', '2026-11-18', 1, 0), ('b', 'sst', '2026-11-18', 0, 0)`);
    send('a', 'c1'); // private today
    send('b', 'c1');
    send('a', 'c1', { at: NOW - 2 * DAY }); // a different day, public
    expect((await body()).climbs).toEqual({ c1: 2 });
  });

  it('leaves out climbs that are off the wall: an archived set, a climb taken down', async () => {
    climb('live'); climb('gone'); climb('stripped', 'old');
    f.db.exec(`update climbs set removed_at = ${NOW} where id = 'gone'`);
    send('a', 'live'); send('a', 'gone'); send('a', 'stripped', { set: 'old' });
    expect((await body()).climbs).toEqual({ live: 1 });
  });

  it('answers for the gym asked only', async () => {
    addMemorial(f.db);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('m1', 'memorial-w1', 'turf', ${NOW - DAY})`);
    climb('here'); climb('there', 'm1');
    send('a', 'here'); send('a', 'there', { set: 'm1', wall: 'memorial-w1', gym: 'memorial' });
    expect((await body()).climbs).toEqual({ here: 1 });
    expect((await body('memorial')).climbs).toEqual({ there: 1 });
  });

  it('carries no names or ids of climbers', async () => {
    climb('c1');
    send('a', 'c1');
    const text = await (await get()).text();
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['climbs', 'since']);
  });
});
