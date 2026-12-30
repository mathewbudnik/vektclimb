// What the streak and crew-month tests share: two gyms on two clocks, sign-in, and rows written straight to the tables.
import { expect, vi } from 'vitest';
import { app } from '../src/index';
import { addMemorial, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
export const h = { f: null as unknown as Fixture, n: 0 };
export const run = (sql: string) => h.f.db.exec(sql);

/** The clock, in UTC. Sessions are kept alive across the jump. */
export function clock(iso: string) {
  vi.setSystemTime(Date.parse(iso));
  run(`update session set expires_at = ${Date.parse(iso) + 9e8}`);
}

/** SST on Chicago's clock and Memorial moved to New York's, so one instant can be two days. */
export function setup(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  h.f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: 0, version: 1 }), crewChanged: async () => {}, forgetNames: async () => {} };
  (h.f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  addMemorial(h.f.db);
  run(`update gyms set timezone = 'America/New_York' where id = 'memorial'`);
  run(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', 0), ('s2', 'memorial-w1', 'turf', 0)`);
  run(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Steep', 40, 'published', 'sp1', 1, 1, 1)`);
  run(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
  for (const [id, grade] of [['p5', 5], ['pn', 'null']]) {
    run(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, status, created_at, updated_at, published_at) values ('${id}', 'sw1', 'sst', 'sp1', null, 'Line', ${grade}, 'marked', 'published', 1, 1, 1)`);
  }
  clock(iso);
}

export const call = (method: string, path: string, cookie?: string, body?: unknown) => {
  const n = ++h.n;
  return app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.8.${n >> 8}.${n & 255}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    h.f.env,
  );
};

export type P = { cookie: string; id: string };
export async function player(name: string): Promise<P> {
  const res = await call('POST', '/api/auth/preview', undefined, { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  expect((await call('POST', '/api/me/profile', cookie, { displayName: name, birthYear: 1990 })).status).toBe(200);
  return { cookie, id: (h.f.db.prepare('select id from players where display_name = ?').get(name) as { id: string }).id };
}

/** A send at an instant. Returns its id. */
export function send(p: P, iso: string, o: { gym?: 'sst' | 'memorial'; grade?: number | null; color?: string } = {}): string {
  const n = ++h.n;
  const [gym, set, wall] = o.gym === 'memorial' ? ['memorial', 's2', 'memorial-w1'] : ['sst', 's1', 'w1'];
  const grade = o.grade === undefined ? 4 : o.grade;
  run(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature)
    values ('c${n}', '${set}', ${n}, 0, 0, '${grade === null ? '' : `V${grade}`}', ${grade}, '${o.color ?? '#7f0f7e'}', 0)`);
  run(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('a${n}', 'ca${n}', '${p.id}', 'c${n}', '${set}', '${wall}', '${gym}', 'vekt', 'CORE', ${Date.parse(iso)}, ${Date.parse(iso)}, 'verified', 1)`);
  return `a${n}`;
}
export const undo = (p: P, id: string) => run(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${id}', '${p.id}', 'v${id}', 1)`);
/** Noon at SST on a day (18:00 UTC is noon CST, 13:00 CDT). */
export const sendOn = (p: P, ...days: string[]) => days.map((d) => send(p, `${d}T18:00:00Z`));
export const tryOn = (p: P, day: string, tries = 2, gym = 'sst') =>
  run(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${p.id}', 'x${++h.n}', '${gym}', '${day}', ${tries}, 1)`);
export function spray(p: P, day: string, o: { result?: 'flash' | 'send' | 'attempt'; problem?: 'p5' | 'pn'; undone?: boolean } = {}): string {
  const id = `l${++h.n}`;
  run(`insert into spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, updated_at, voided_at)
    values ('${id}', '${id}', '${p.id}', '${o.problem ?? 'p5'}', 'sw1', 'sst', '${o.result ?? 'send'}', null, '${day}', ${Date.parse(`${day}T18:00:00Z`)}, 1, 1, ${o.undone ? 1 : 'null'})`);
  return id;
}
export const hide = (p: P, day: string, gym = 'sst') =>
  run(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('${p.id}', '${gym}', '${day}', 1, 1)`);
