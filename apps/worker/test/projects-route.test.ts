// POST /api/climbs/:id/tries, PUT /api/climbs/:id/project, GET /api/me/climbs and GET /api/me/projects.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MyClimbsSchema, ProjectsSchema } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY}), ('old', 'w1', 'archived', ${NOW - 30 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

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

const climb = (id: string, set = 's1') =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', '${set}', ${++seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
const send = (user: string, climbId: string, o: { at?: number; eff?: number; flash?: boolean; before?: number | null; set?: string } = {}) => {
  const at = o.at ?? NOW;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, tries_before)
    values ('a${++seq}', 'ca${seq}', '${user}', '${climbId}', '${o.set ?? 's1'}', 'w1', 'sst', 'vekt', ${o.flash ? 1 : 0}, 'CORE', ${at}, ${o.eff ?? at}, 'verified', 1, ${o.before ?? 'null'})`);
};
const tries = async (cookie: string, climbId: string, delta: 1 | -1) => {
  const res = await call('POST', `/api/climbs/${climbId}/tries`, { delta }, cookie);
  expect(res.status).toBe(200);
  return ((await res.json()) as { tries: number }).tries;
};
const mine = async (cookie: string) => {
  const res = await call('GET', '/api/me/climbs?gym=sst', undefined, cookie);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return MyClimbsSchema.parse(await res.json()).climbs;
};
const projects = async (cookie: string) => {
  const res = await call('GET', '/api/me/projects', undefined, cookie);
  expect(res.status).toBe(200);
  return ProjectsSchema.parse(await res.json());
};

describe('projects and tries routes', () => {
  it('signed out is 401', async () => {
    climb('c1');
    expect((await call('POST', '/api/climbs/c1/tries', { delta: 1 })).status).toBe(401);
    expect((await call('PUT', '/api/climbs/c1/project', { on: true })).status).toBe(401);
    expect((await call('GET', '/api/me/climbs?gym=sst')).status).toBe(401);
    expect((await call('GET', '/api/me/projects')).status).toBe(401);
  });

  it('plus adds a try and returns the total', async () => {
    const me = await player('Mat');
    climb('c1');
    expect(await tries(me.cookie, 'c1', 1)).toBe(1);
    expect(await tries(me.cookie, 'c1', 1)).toBe(2);
    expect((await call('POST', '/api/climbs/nope/tries', { delta: 1 }, me.cookie)).status).toBe(404);
    expect((await call('POST', '/api/climbs/c1/tries', { delta: 2 }, me.cookie)).status).toBe(400);
  });

  it('a suspended player keeps their private tries and projects (suspension is solo, not silence)', async () => {
    const me = await player('Sus');
    climb('c1');
    f.db.exec(`update players set suspended_until = ${Date.now() + 86_400_000} where id = '${me.id}'`);
    expect(await tries(me.cookie, 'c1', 1)).toBe(1);
    expect((await call('PUT', '/api/climbs/c1/project', { on: true }, me.cookie)).status).toBe(200);
  });

  it('tries on a climb of an archived set is 404', async () => {
    const me = await player('Mat');
    climb('stripped', 'old');
    const res = await call('POST', '/api/climbs/stripped/tries', { delta: 1 }, me.cookie);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'climb_not_found' });
    expect(f.db.prepare('select count(*) as n from climb_tries').get()).toEqual({ n: 0 });
  });

  it('minus never goes below zero', async () => {
    const me = await player('Mat');
    climb('c1');
    expect(await tries(me.cookie, 'c1', -1)).toBe(0);
    await tries(me.cookie, 'c1', 1);
    expect(await tries(me.cookie, 'c1', -1)).toBe(0);
    expect(await tries(me.cookie, 'c1', -1)).toBe(0);
    expect(f.db.prepare('select count(*) as n from climb_tries where tries < 0').get()).toEqual({ n: 0 });
  });

  it('tries on a sent climb is 409 and unchanged', async () => {
    const me = await player('Mat');
    climb('c1');
    await tries(me.cookie, 'c1', 1);
    send(me.id, 'c1');
    const res = await call('POST', '/api/climbs/c1/tries', { delta: 1 }, me.cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'sent' });
    expect(f.db.prepare('select sum(tries) as n from climb_tries').get()).toEqual({ n: 1 });
  });

  it('tries on another day add up', async () => {
    const me = await player('Mat');
    climb('c1');
    await tries(me.cookie, 'c1', 1);
    await tries(me.cookie, 'c1', 1);
    vi.setSystemTime(NOW + DAY);
    expect(await tries(me.cookie, 'c1', 1)).toBe(3);
    expect(f.db.prepare('select count(*) as n from climb_tries').get()).toEqual({ n: 2 });
    // Minus takes from today first, then from the latest earlier day.
    expect(await tries(me.cookie, 'c1', -1)).toBe(2);
    expect(await tries(me.cookie, 'c1', -1)).toBe(1);
    expect(f.db.prepare('select tries from climb_tries order by day').all()).toEqual([{ tries: 1 }, { tries: 0 }]);
  });

  it('a try tapped before the climb\'s set started (at 0) counts on the set\'s first day, never 1970', async () => {
    const me = await player('Mat');
    climb('c1');
    expect((await call('POST', '/api/climbs/c1/tries', { delta: 1, at: 0 }, me.cookie)).status).toBe(200);
    expect(f.db.prepare('select day from climb_tries').all()).toEqual([{ day: '2026-11-13' }]);
  });

  it('a replayed try counts on the day it was tapped, and a tap time in the future counts as now', async () => {
    const me = await player('Mat');
    climb('c1');
    vi.setSystemTime(NOW + DAY); // the phone was offline yesterday and replays today
    const res = await call('POST', '/api/climbs/c1/tries', { delta: 1, at: NOW }, me.cookie);
    expect(res.status).toBe(200);
    await call('POST', '/api/climbs/c1/tries', { delta: 1, at: NOW + 9 * DAY }, me.cookie);
    expect(f.db.prepare('select day, tries from climb_tries order by day').all()).toEqual([
      { day: '2026-11-18', tries: 1 },
      { day: '2026-11-19', tries: 1 },
    ]);
  });

  it('a try sent again with the same client id (its answer was lost) counts once, for plus and for minus', async () => {
    const me = await player('Mat');
    climb('c1');
    const post = async (body: unknown) => {
      const res = await call('POST', '/api/climbs/c1/tries', body, me.cookie);
      expect(res.status).toBe(200);
      return ((await res.json()) as { tries: number }).tries;
    };
    expect(await post({ delta: 1, at: NOW, clientId: 't1' })).toBe(1);
    expect(await post({ delta: 1, at: NOW, clientId: 't1' })).toBe(1);
    expect(await post({ delta: 1, at: NOW, clientId: 't2' })).toBe(2);
    expect(await post({ delta: -1, at: NOW, clientId: 't3' })).toBe(1);
    expect(await post({ delta: -1, at: NOW, clientId: 't3' })).toBe(1);
    expect(await post({ delta: 1, at: NOW })).toBe(2); // an older build sends no id: counted as before
  });

  it('project on and off', async () => {
    const me = await player('Mat');
    climb('c1');
    expect((await call('PUT', '/api/climbs/nope/project', { on: true }, me.cookie)).status).toBe(404);
    for (let i = 0; i < 2; i++) {
      const res = await call('PUT', '/api/climbs/c1/project', { on: true }, me.cookie);
      expect(await res.json()).toEqual({ ok: true });
    }
    expect(f.db.prepare('select count(*) as n from projects').get()).toEqual({ n: 1 });
    await call('PUT', '/api/climbs/c1/project', { on: false }, me.cookie);
    expect(f.db.prepare('select count(*) as n from projects').get()).toEqual({ n: 0 });
  });

  it('me/climbs lists tries and projects, yours only, live only', async () => {
    const me = await player('Mat');
    const other = await player('Lena');
    for (const id of ['tried', 'proj', 'both', 'sentproj', 'sent', 'other', 'plain']) climb(id);
    climb('stripped', 'old');
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, removed_at)
      values ('gone', 's1', ${++seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0, ${NOW})`);
    await tries(me.cookie, 'tried', 1);
    await tries(me.cookie, 'both', 1);
    await tries(me.cookie, 'both', 1);
    await tries(me.cookie, 'sentproj', 1);
    await tries(me.cookie, 'sent', 1);
    await tries(me.cookie, 'stripped', 1).catch(() => {});
    await tries(other.cookie, 'other', 1);
    for (const id of ['proj', 'both', 'sentproj', 'stripped', 'gone']) await call('PUT', `/api/climbs/${id}/project`, { on: true }, me.cookie);
    send(me.id, 'sentproj');
    send(me.id, 'sent');
    expect(await mine(me.cookie)).toEqual({
      tried: { tries: 1, project: false },
      proj: { tries: 0, project: true },
      both: { tries: 2, project: true },
      sentproj: { tries: 0, project: true },
    });
    expect((await call('GET', '/api/me/climbs?gym=nowhere', undefined, me.cookie)).status).toBe(404);
  });

  it('me/projects splits open and sent with sentOnTry 6', async () => {
    const me = await player('Mat');
    for (const id of ['o1', 'o2', 's1x', 's2x', 's3x']) climb(id);
    await tries(me.cookie, 'o1', 1);
    await tries(me.cookie, 'o1', 1);
    await tries(me.cookie, 'o2', 1);
    for (const [i, id] of ['o1', 'o2', 's1x', 's2x', 's3x'].entries()) {
      vi.setSystemTime(NOW + i * 1000);
      await call('PUT', `/api/climbs/${id}/project`, { on: true }, me.cookie);
    }
    send(me.id, 's1x', { at: NOW + 10, before: 5 });
    send(me.id, 's1x', { at: NOW + 99, before: 0 }); // a later repeat does not count
    send(me.id, 's2x', { at: NOW + 20, flash: true });
    send(me.id, 's3x', { at: NOW + 30 });
    // Tries logged before a send still count toward the total once the project is sent.
    f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${me.id}', 's1x', 'sst', '2026-11-30', 5, ${NOW})`);
    const p = await projects(me.cookie);
    expect(p.open.map((r) => r.climbId)).toEqual(['o2', 'o1']);
    expect(p.tries).toBe(8);
    expect(p.sent.map((r) => [r.climbId, r.sentOnTry, r.sentAt])).toEqual([
      ['s3x', null, NOW + 30],
      ['s2x', 1, NOW + 20],
      ['s1x', 6, NOW + 10],
    ]);
    expect(p.open[1]).toMatchObject({ gym: 'sst', wallId: 'w1', wall: 'The Arch', grade: 'V4', holdColor: '#7f0f7e', tries: 2, sentOnTry: null, sentAt: null });
    expect(p.open[1]!.setStartedAt).toBe(NOW - 5 * DAY);
  });

  it('sentAt is when the send happened, not when it arrived', async () => {
    const me = await player('Mat');
    climb('c1');
    f.db.exec(`insert into projects (user_id, climb_id, created_at) values ('${me.id}', 'c1', 0)`);
    send(me.id, 'c1', { at: NOW, eff: NOW - 3 * DAY });
    const p = await projects(me.cookie);
    expect(p.sent.map((r) => r.sentAt)).toEqual([NOW - 3 * DAY]);
  });

  it('a project sent with no tries logged and not flashed has sentOnTry null', async () => {
    const me = await player('Mat');
    climb('p0');
    await call('PUT', '/api/climbs/p0/project', { on: true }, me.cookie);
    send(me.id, 'p0', { before: 0 });
    expect((await projects(me.cookie)).sent[0]!.sentOnTry).toBeNull();
  });

  it('a project on an archived set or removed climb is dropped', async () => {
    const me = await player('Mat');
    climb('live');
    climb('stripped', 'old');
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, removed_at)
      values ('gone', 's1', ${++seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0, ${NOW})`);
    for (const id of ['live', 'stripped', 'gone']) await call('PUT', `/api/climbs/${id}/project`, { on: true }, me.cookie);
    const p = await projects(me.cookie);
    expect(p.open.map((r) => r.climbId)).toEqual(['live']);
    expect(p.sent).toEqual([]);
  });

  it('a project at a gym this build does not know is skipped', async () => {
    const me = await player('Mat');
    climb('live');
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
      ('mars', 'mars', 'Mars', 'America/Chicago', 0, 0, '{}', '{}')`);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('mw', 'mars', 'Red Wall', '[]', '{}', 0)`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms', 'mw', 'turf', ${NOW - DAY})`);
    climb('away', 'ms');
    for (const id of ['live', 'away']) f.db.exec(`insert into projects (user_id, climb_id, created_at) values ('${me.id}', '${id}', ${NOW})`);
    const p = await projects(me.cookie);
    expect(p.open.map((r) => r.climbId)).toEqual(['live']);
  });

  it('cache-control is private, no-store', async () => {
    const me = await player('Mat');
    climb('c1');
    expect((await call('POST', '/api/climbs/c1/tries', { delta: 1 }, me.cookie)).headers.get('cache-control')).toBe('private, no-store');
    expect((await call('PUT', '/api/climbs/c1/project', { on: true }, me.cookie)).headers.get('cache-control')).toBe('private, no-store');
    expect((await call('GET', '/api/me/projects', undefined, me.cookie)).headers.get('cache-control')).toBe('private, no-store');
    expect((await call('GET', '/api/me/climbs?gym=sst', undefined, me.cookie)).headers.get('cache-control')).toBe('private, no-store');
  });
});
