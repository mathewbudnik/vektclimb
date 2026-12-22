// The setter board poll (GET /day/:date): its reads run side by side, and what it answers is unchanged (D37c).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { NOW } from './sets-fixture';
import { ORIGIN, owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;
let authorization: string;
let orange: string;

const DATE = '2026-11-18'; // NOW in Chicago
const OTHER = '2026-11-25';
const API = '/api/setter';

beforeEach(async () => {
  // fixed ids and a fixed clock, so the whole answer (rev included) is the same on every run
  let n = 0;
  vi.spyOn(crypto, 'randomUUID').mockImplementation(() => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = setterFixture();
  const login = await app.request(
    `${ORIGIN}/api/auth/preview`,
    { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '10.9.2.1' }, body: JSON.stringify({ key: 'a'.repeat(32), name: 'owner' }) },
    f.env,
  );
  authorization = `Bearer ${login.headers.get('set-auth-token')}`;
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, cookie);
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  const add = async (name: string, hex: string) => {
    const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name, hex }, cookie)).json();
    return list.find((c: { name: string }) => c.name === name).id as string;
  };
  orange = await add('Orange', '#fd8c25');
  const blue = await add('Blue', '#376bfb');
  // a plan on the date for The Arch, a pending set on another date for the Cave
  const plan = async (date: string, walls: unknown[]) => {
    const rev = (await (await f.call('GET', `${API}/gyms/sst/day/${date}`, undefined, cookie)).json()).rev;
    expect((await f.call('PUT', `${API}/gyms/sst/day/${date}`, { rev, walls }, cookie)).status).toBe(200);
  };
  await plan(OTHER, [{ wallId: 'w2', distribution: [{ colorId: blue, counts: { '3': 2 } }] }]);
  await plan(DATE, [{ wallId: 'w1', distribution: [{ colorId: orange, counts: { '5': 5 } }] }]);
  // a stretch held by someone who has since left the team: their name comes from the second read
  f.addStaff('gone@example.com', 'setter');
  const gone = f.db.prepare(`select id from setter_staff where email = 'gone@example.com'`).get() as { id: string };
  const set = f.db.prepare(`select id from setter_sets where wall_id = 'w1' and status = 'pending'`).get() as { id: string };
  f.db.prepare('insert into setter_stretches (set_id, n, staff_id, claimed_at) values (?, 1, ?, ?)').run(set.id, gone.id, NOW);
  f.db.prepare('update setter_staff set removed_at = 1 where id = ?').run(gone.id);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = Omit<Response, 'json'> & { json: () => Promise<any> };
const read = async (headers: Record<string, string>, rev?: string): Promise<Res> =>
  app.request(`${ORIGIN}${API}/gyms/sst/day/${DATE}${rev ? `?rev=${encodeURIComponent(rev)}` : ''}`, { headers: { origin: ORIGIN, 'cf-connecting-ip': '10.9.2.2', ...headers } }, f.env);
const get = async () => (await read({ cookie })).json();

describe('the board poll answers as before', () => {
  it('the whole day, rev included, for the owner by cookie', async () => {
    const res = await read({ cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const day = await res.json();
    expect(Object.values(day.names)).toContain('gone');
    expect(day).toMatchSnapshot();
  });

  it('the same day by bearer token, and a 401 signed out', async () => {
    const byCookie = await get();
    const byToken = await read({ authorization });
    expect(byToken.status).toBe(200);
    expect(await byToken.json()).toEqual(byCookie);
    const out = await read({});
    expect(out.status).toBe(401);
    expect(await out.json()).toMatchSnapshot();
  });

  it('answers 204 to an unchanged rev and a new rev after a plan save, a notice, a publish or a synced live climb', async () => {
    const steps: [string, () => Promise<unknown> | void][] = [
      ['plan save', async () => {
        const rev = (await get()).rev;
        await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev, walls: [{ wallId: 'w1', distribution: [{ colorId: orange, counts: { '5': 6 } }] }] }, cookie);
      }],
      ['notice', () => void f.db.exec(`insert into setter_notices (id, staff_id, gym_id, kind, text, link, created_at) select 'n1', id, 'sst', 'claimed', 'x', '/', ${NOW} from setter_staff where name = 'owner'`)],
      // what a publish leaves behind: the Cave's old set archived and its pending set up
      ['publish', () => void f.db.exec(`update setter_sets set status = 'archived' where wall_id = 'w2' and status = 'current'; update setter_sets set status = 'current' where wall_id = 'w2' and status = 'pending'`)],
      ['live climb synced', () => void f.db.exec(`update climbs set grade_numeric = 12 where id = 'c1'`)],
    ];
    for (const [name, step] of steps) {
      const { rev } = await get();
      expect((await read({ cookie }, rev)).status, `${name}: unchanged`).toBe(204);
      await step();
      const res = await read({ cookie }, rev);
      expect(res.status, `${name}: changed`).toBe(200);
      expect((await res.json()).rev, name).not.toBe(rev);
    }
  });
});

describe('the board poll reads side by side', () => {
  it('waits on 7 database round trips in a row, not 19', async () => {
    // Every query waits for one shared timer tick; queries sent together share a tick, so ticks = round trips in a row.
    let tick: Promise<void> | null = null;
    let ticks = 0;
    let calls = 0;
    const roundTrip = () => (calls++, tick ??= (ticks++, new Promise<void>((r) => setTimeout(() => ((tick = null), r()), 0))));
    const wrap = <T extends object>(s: T): T =>
      new Proxy(s, {
        get(t, k) {
          const v = Reflect.get(t, k) as unknown;
          if (k === 'bind') return (...a: unknown[]) => wrap((v as (...x: unknown[]) => T)(...a));
          if (k === 'all' || k === 'first' || k === 'run' || k === 'raw') return async (...a: unknown[]) => (await roundTrip(), (v as (...x: unknown[]) => unknown)(...a));
          return v;
        },
      });
    const db = f.env.DB;
    const prepare = db.prepare.bind(db);
    const batch = db.batch.bind(db);
    db.prepare = ((sql: string) => wrap(prepare(sql))) as typeof db.prepare;
    db.batch = (async (s: D1PreparedStatement[]) => (await roundTrip(), batch(s))) as typeof db.batch;
    const res = await read({ cookie });
    expect(res.status).toBe(200);
    // 4 to sign in and find the gym and staff row, then 3 for the day (was 19 in a row); still 21 queries in all
    expect(ticks).toBeLessThanOrEqual(7);
    expect(calls).toBeLessThanOrEqual(21);
  });
});
