// GET /api/me/progress: pyramid, bests and week run from the player's ascents.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressSchema } from '@vekt/shared';
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 26, 18);
const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 30 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (cookie?: string) =>
  app.request(`${ORIGIN}/api/me/progress`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);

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

const progress = async (cookie: string) => {
  const res = await call(cookie);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return ProgressSchema.parse(await res.json());
};
const send = (user: string, at: number, o: { eff?: number; climbId?: string; grade?: number | null; flash?: boolean; counts?: boolean; reason?: string } = {}) => {
  const id = `a${++seq}`;
  const climbId = o.climbId ?? `c${seq}`;
  const grade = o.grade === undefined ? 4 : o.grade;
  if (!o.climbId) f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${climbId}', 's1', ${seq}, 0, 0, 'V?', ${grade === null ? 'null' : grade}, '#7f0f7e', '[]', 0)`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
    values ('${id}', 'ca${seq}', '${user}', '${climbId}', 's1', 'w1', 'sst', 'vekt', ${o.flash ? 1 : 0}, 'CORE', ${at}, ${o.eff ?? at}, 'verified', ${o.counts === false ? 0 : 1}, ${o.reason ? `'${o.reason}'` : 'null'})`);
  return id;
};

describe('progress route', () => {
  it('signed out gets 401', async () => {
    expect((await call()).status).toBe(401);
  });

  it('is empty for a player with nothing yet', async () => {
    const me = await player('Mat');
    const p = await progress(me.cookie);
    expect(p.pyramid.all.rows).toEqual([]);
    expect(p.bests.hardestSend).toBeNull();
    expect(p.currentRun).toBe(0);
  });

  it('shows a send that was logged ungraded once its climb has a grade', async () => {
    const me = await player('Mat');
    send(me.id, NOW - HOUR, { grade: 3, counts: false, reason: 'ungraded' });
    const p = await progress(me.cookie);
    expect(p.pyramid.all.hardest).toBe(3);
    expect(p.pyramid.all.rows.find((r) => r.grade === 3)?.sends).toBe(1);
  });

  it('a back-dated send counts in the window of the day it happened, and the first send per climb follows that day', async () => {
    const me = await player('Mat');
    send(me.id, NOW - HOUR, { grade: 5, eff: NOW - 60 * DAY });
    send(me.id, NOW - 2 * HOUR, { grade: 3 });
    const p = await progress(me.cookie);
    expect(p.pyramid.d30.sends).toBe(1);
    expect(p.pyramid.d90.sends).toBe(2);
    expect(p.pyramid.d30.hardest).toBe(3);
  });

  it('of two sends of one climb, the one that happened first is the first send, whatever arrived first', async () => {
    const me = await player('Mat');
    send(me.id, NOW - 2 * HOUR, { grade: 5, eff: NOW - DAY });
    const first = send(me.id, NOW - HOUR, { grade: 5, climbId: `c${seq}`, eff: NOW - 60 * DAY });
    expect(first).toBeTruthy();
    const p = await progress(me.cookie);
    expect(p.pyramid.d30.sends).toBe(0);
    expect(p.pyramid.d90.sends).toBe(1);
  });

  it("leaves out another player's sends", async () => {
    const me = await player('Mat');
    const other = await player('Sam');
    send(other.id, NOW - HOUR, { grade: 9 });
    send(me.id, NOW - 2 * HOUR, { grade: 2 });
    const p = await progress(me.cookie);
    expect(p.pyramid.all.sends).toBe(1);
    expect(p.pyramid.all.hardest).toBe(2);
  });
});
