// K15: a published wall pushes once, at the next full hour once every climb is up (18:00 gym time as the fallback).
// pushSweep runs at each tick time a test names, so markReady runs as the cron would.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pushSweep } from '../src/push/sweep';
import { HOUR, addMemorial, addPlayer } from './sets-fixture';
import { setterFixture, type SetterFixture } from './setter-fixture';

const { sendPush } = vi.hoisted(() => ({ sendPush: vi.fn() }));
vi.mock('../src/push/webpush', () => ({ sendPush }));

const MIN = 60_000;
// 2026-11-25 is CST in Chicago (UTC-6).
const chi = (h: number, m = 0, day = 25) => Date.UTC(2026, 10, day, h + 6, m);
let f: SetterFixture;

beforeEach(() => {
  f = setterFixture();
  addMemorial(f.db);
  sendPush.mockReset();
  sendPush.mockResolvedValue('ok');
  addPlayer(f.db, 'me', 'Mat');
  f.db.exec(`update players set home_gym_id = 'sst', push_baseline_at = 1 where id = 'me'`);
  subscribe('me');
});
afterEach(() => vi.restoreAllMocks());

const subscribe = (user: string, device = 'phone') =>
  f.db.exec(`insert into push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
    values ('ps-${user}-${device}', '${user}', 'https://push.example.invalid/${user}/${device}', 'key', 'secret', 0)`);

type Publish = {
  /** Total climbs in the setter set; the first `held` of them stay off the map. */
  climbs?: number;
  held?: number;
  /** Rows that are deleted or stripped and never count. */
  gone?: number;
  setDate?: number | null;
  wall?: string;
  gym?: string;
};
let seq = 0;
/** A live game set the way publishSet leaves it, plus its setter set. `setDate: null` is a Plastic set (no setter row). */
function publish(setId: string, startedAt: number, o: Publish = {}) {
  const wall = o.wall ?? 'w1';
  const total = o.climbs ?? 2;
  const held = o.held ?? 0;
  f.db.exec(`update sets set ended_at = ${startedAt}, status = 'archived' where wall_id = '${wall}' and ended_at is null`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('${setId}', '${wall}', 'turf', ${startedAt})`);
  const setDate = o.setDate === undefined ? startedAt - HOUR : o.setDate;
  if (setDate != null) {
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, live_set_id, created_at, published_at)
      values ('ss-${setId}', '${o.gym ?? 'sst'}', '${wall}', 'Set', ${setDate}, 'current', '${setId}', ${startedAt}, ${startedAt})`);
  }
  for (let n = 0; n < total; n++) {
    const id = `${setId}-c${n}`;
    const isHeld = n < held;
    if (!isHeld || setDate == null) addLive(setId, id);
    if (setDate != null) {
      f.db.exec(`insert into setter_climbs (id, set_id, wall_id, grade, live_climb_id, created_at, updated_at)
        values ('sc-${id}', 'ss-${setId}', '${wall}', 5, ${isHeld ? 'null' : `'${id}'`}, ${startedAt}, ${startedAt})`);
    }
  }
  for (let n = 0; n < (o.gone ?? 0); n++) {
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, created_at, updated_at, deleted_at, stripped_at)
      values ('sc-gone-${setId}-${n}', 'ss-${setId}', '${wall}', ${startedAt}, ${startedAt}, ${n % 2 ? startedAt : 'null'}, ${n % 2 ? 'null' : startedAt})`);
  }
}
/** Puts a set back up the way publishSet(wasLive) does: its setter climbs already had live rows in an older game set. */
const putBack = (setId: string) => {
  f.db.exec(`insert into sets (id, wall_id, status, started_at, ended_at) values ('old-${setId}', 'w1', 'archived', 0, 1)`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('oc-${setId}', 'old-${setId}', 'sc-${setId}-c0', 1, 0, 0, 'V5', 5, '#7f0f7e', '[]', 0)`);
};
const addLive = (setId: string, id: string) =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', '${setId}', ${++seq}, 0, 0, 'V5', 5, '#7f0f7e', '[]', 0)`);
/** A held-back climb gets fixed and goes up alone, as addLiveClimb does. */
const fixHeld = (setId: string, n: number, at: number) => {
  const id = `${setId}-c${n}`;
  addLive(setId, id);
  f.db.exec(`update setter_climbs set live_climb_id = '${id}', updated_at = ${at} where id = 'sc-${id}'`);
};
const tick = (t: number) => pushSweep(f.env, t);
const pushes = () => sendPush.mock.calls.map(([, , p]) => [p.body, p.url, p.tag]);
const claims = () => (f.db.prepare(`select count(*) n from push_sent where item_id like '%newset:%'`).get() as { n: number }).n;
const ready = () => f.db.prepare('select set_id, ready_at from new_set_ready order by set_id').all();

describe('once per wall (Review Focus 1)', () => {
  it('waits for the next hour, goes once, and a re-publish or an edit the same day does not push again', async () => {
    publish('s1', chi(11, 10));
    await tick(chi(11, 10));
    await tick(chi(11, 50));
    expect(sendPush).not.toHaveBeenCalled();
    expect(claims()).toBe(0);
    // Tagging every live climb bumps updated_at; it must not move the 12:00 push.
    f.db.exec(`update setter_climbs set updated_at = ${chi(11, 40)}`);
    await tick(chi(12));
    expect(pushes()).toEqual([['New set on The Arch at Silver Street: 2 climbs', '/?gym=sst&wall=w1', 'new_set']]);
    await tick(chi(12, 10));
    expect(sendPush).toHaveBeenCalledOnce();

    publish('s2', chi(13, 5), { climbs: 3 });
    await tick(chi(13, 10));
    await tick(chi(14));
    await tick(chi(14, 10));
    f.db.exec(`update setter_climbs set updated_at = ${chi(15)}`);
    await tick(chi(15, 10));
    expect(sendPush).toHaveBeenCalledOnce();
  });

  it('the same wall reset the next day pushes again', async () => {
    publish('s1', chi(11, 10));
    await tick(chi(11, 10));
    await tick(chi(12));
    publish('s2', chi(10, 5, 26), { climbs: 4 });
    await tick(chi(10, 10, 26));
    await tick(chi(11, 0, 26));
    expect(pushes().map((p) => p[0])).toEqual([
      'New set on The Arch at Silver Street: 2 climbs',
      'New set on The Arch at Silver Street: 4 climbs',
    ]);
  });

  it('the ready record is written once per set and never moved', async () => {
    publish('s1', chi(11, 10));
    await tick(chi(11, 10));
    await tick(chi(11, 20));
    expect(ready()).toEqual([{ set_id: 's1', ready_at: chi(11, 10) }]);
    f.db.exec(`update setter_climbs set updated_at = ${chi(11, 40)}`);
    await tick(chi(11, 50));
    expect(ready()).toEqual([{ set_id: 's1', ready_at: chi(11, 10) }]);
  });
});

describe('not yet (Review Focus 2)', () => {
  it('a held-back climb holds the push; fixing it pushes at the next hour with the full count', async () => {
    publish('s1', chi(10), { climbs: 3, held: 1 });
    for (const t of [chi(10), chi(11), chi(13)]) await tick(t);
    expect(sendPush).not.toHaveBeenCalled();
    expect(claims()).toBe(0);
    expect(ready()).toEqual([]);
    fixHeld('s1', 0, chi(14, 20));
    await tick(chi(14, 30));
    expect(ready()).toEqual([{ set_id: 's1', ready_at: chi(14, 30) }]);
    await tick(chi(14, 50));
    expect(sendPush).not.toHaveBeenCalled();
    await tick(chi(15));
    expect(pushes().map((p) => p[0])).toEqual(['New set on The Arch at Silver Street: 3 climbs']);
  });

  it('left unfixed, the wall pushes at 18:00 with the live count only', async () => {
    publish('s1', chi(10), { climbs: 3, held: 1 });
    await tick(chi(10));
    await tick(chi(17, 50));
    expect(sendPush).not.toHaveBeenCalled();
    expect(claims()).toBe(0);
    await tick(chi(18));
    expect(pushes().map((p) => p[0])).toEqual(['New set on The Arch at Silver Street: 2 climbs']);
  });

  it('deleted and stripped slots do not hold a wall back', async () => {
    publish('s1', chi(10), { climbs: 2, gone: 2 });
    await tick(chi(10, 5));
    await tick(chi(11));
    expect(pushes().map((p) => p[0])).toEqual(['New set on The Arch at Silver Street: 2 climbs']);
  });

  it('a wall dated yesterday waits for the evening fallback', async () => {
    publish('s1', chi(10), { setDate: chi(10) - 24 * HOUR });
    await tick(chi(10, 5));
    await tick(chi(12));
    expect(ready()).toEqual([]);
    expect(sendPush).not.toHaveBeenCalled();
    await tick(chi(18));
    expect(sendPush).toHaveBeenCalledOnce();
  });

  it('a put-back set dated more than 7 days earlier gives no push', async () => {
    publish('s1', chi(10), { setDate: chi(10) - 8 * 24 * HOUR });
    for (const t of [chi(10, 5), chi(12), chi(18), chi(19)]) await tick(t);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('a Plastic set (no setter row) pushes at the hour after it opens', async () => {
    publish('p1', chi(9, 20), { setDate: null, climbs: 5 });
    await tick(chi(9, 30));
    await tick(chi(10));
    expect(pushes().map((p) => p[0])).toEqual(['New set on The Arch at Silver Street: 5 climbs']);
  });
});

describe('text (Review Focus 3)', () => {
  it('names the wall, the gym and a count, never a grade', async () => {
    publish('s1', chi(11, 10)); // two V5 climbs
    await tick(chi(11, 10));
    await tick(chi(12));
    const [body, url] = pushes()[0]!;
    expect(body).toBe('New set on The Arch at Silver Street: 2 climbs');
    expect(`${body} ${url}`).not.toMatch(/V\d|5\.\d|scout/);
    const inbox = f.db.prepare(`select item_id from push_sent where item_id like '%newset:%'`).all();
    expect(inbox).toEqual([{ item_id: 'sst|newset:w1:2026-11-25' }]);
  });
});

describe('who gets it (Review Focus 4)', () => {
  it('a switched-off, suspended, other-gym or no-device player gets none, and the others are unharmed', async () => {
    for (const id of ['off', 'susp', 'elsewhere', 'nodevice']) {
      addPlayer(f.db, id, id);
      f.db.exec(`update players set home_gym_id = '${id === 'elsewhere' ? 'memorial' : 'sst'}', push_baseline_at = 1 where id = '${id}'`);
      if (id !== 'nodevice') subscribe(id);
    }
    f.db.exec(`update players set push_new_set = 0 where id = 'off'`);
    f.db.exec(`update players set suspended_until = ${chi(23)} where id = 'susp'`);
    publish('s1', chi(11, 10));
    await tick(chi(11, 10));
    await tick(chi(12));
    expect(sendPush.mock.calls.map(([, sub]) => sub.endpoint)).toEqual(['https://push.example.invalid/me/phone']);
    const who = (id: string) => (f.db.prepare(`select count(*) n from push_sent where user_id = ? and item_id like '%newset:%'`).get(id) as { n: number }).n;
    expect([who('me'), who('off'), who('susp'), who('elsewhere'), who('nodevice')]).toEqual([1, 1, 1, 0, 0]);
  });

  it('the hourly cap leaves a second wall unclaimed until the hour has passed', async () => {
    publish('a', chi(11, 10), { wall: 'w1' });
    await tick(chi(11, 10));
    publish('b', chi(12, 5), { wall: 'w2' });
    await tick(chi(12, 10)); // wall A is due since 12:00; this late tick sends it
    expect(pushes().map((p) => p[0])).toEqual(['New set on The Arch at Silver Street: 2 climbs']);
    await tick(chi(13, 5)); // wall B is due at 13:00 but the last new-set push was at 12:10
    expect(sendPush).toHaveBeenCalledOnce();
    expect(claims()).toBe(1);
    await tick(chi(13, 10));
    expect(pushes().map((p) => p[0])).toEqual([
      'New set on The Arch at Silver Street: 2 climbs',
      'New set on Cave at Silver Street: 2 climbs',
    ]);
  });

  it('a wall due more than 3 hours ago is claimed silently (no backlog after a deploy)', async () => {
    publish('s1', chi(10), { setDate: null });
    await tick(chi(10, 5)); // recorded ready, due at 11:00; no sweep ran until after the window
    await tick(chi(14, 10));
    expect(sendPush).not.toHaveBeenCalled();
    expect(claims()).toBe(1);
  });
});

describe('overlap and time zones (Review Focus 5)', () => {
  it('two sweeps at the due time send one push per device', async () => {
    subscribe('me', 'tablet');
    publish('s1', chi(11, 10));
    await tick(chi(11, 10));
    await Promise.all([tick(chi(12)), tick(chi(12))]);
    expect(sendPush).toHaveBeenCalledTimes(2);
    expect(new Set(sendPush.mock.calls.map(([, sub]) => sub.endpoint)).size).toBe(2);
  });

  it("a Los Angeles gym's held-back wall pushes at 18:00 Los Angeles, not 18:00 Chicago", async () => {
    f.db.exec(`update gyms set timezone = 'America/Los_Angeles' where id = 'sst'`);
    const la = (h: number, m = 0, day = 25) => Date.UTC(2026, 10, day, h + 8, m);
    publish('s1', la(10), { climbs: 3, held: 1 });
    await tick(la(10));
    await tick(Date.UTC(2026, 10, 26, 0, 5)); // 18:05 Chicago, 16:05 Los Angeles
    expect(sendPush).not.toHaveBeenCalled();
    await tick(Date.UTC(2026, 10, 26, 1, 55));
    expect(sendPush).not.toHaveBeenCalled();
    await tick(Date.UTC(2026, 10, 26, 2));
    expect(sendPush).toHaveBeenCalledOnce();
  });

  it('a wall due inside quiet hours is claimed and not pushed', async () => {
    publish('s1', chi(21, 10));
    await tick(chi(21, 10));
    await tick(chi(22));
    expect(sendPush).not.toHaveBeenCalled();
    expect(claims()).toBe(1);
  });
});

describe('following a gym (K21)', () => {
  const MEMORIAL = { wall: 'memorial-w1', gym: 'memorial' };
  const follow = async (name: string, verb: 'PUT' | 'DELETE' = 'PUT') => {
    const s = await f.signIn(name);
    expect((await f.call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, s.cookie)).status).toBe(200);
    return s;
  };
  const sam = async () => {
    const s = await follow('Sam');
    f.db.exec(`update players set home_gym_id = 'sst', push_baseline_at = 1 where id = '${s.id}'`);
    subscribe(s.id);
    return s;
  };
  const memorialPushes = () => pushes().filter((p) => String(p[0]).includes('Memorial'));

  it('a follower of Memorial whose home is Silver Street gets its push; a non-follower does not; unfollowing stops it', async () => {
    const s = await sam();
    addPlayer(f.db, 'kim', 'Kim');
    f.db.exec(`update players set home_gym_id = 'sst', push_baseline_at = 1 where id = 'kim'`);
    subscribe('kim');
    expect((await f.call('PUT', '/api/gyms/memorial/follow', undefined, s.cookie)).status).toBe(200);

    publish('m1', chi(11, 10), MEMORIAL);
    await tick(chi(11, 10));
    await tick(chi(12));
    expect(memorialPushes()).toEqual([['New set on Memorial Wall at Memorial City: 2 climbs', '/?gym=memorial&wall=memorial-w1', 'new_set']]);
    expect(sendPush).toHaveBeenCalledOnce();
    expect(sendPush.mock.calls[0]![1].endpoint).toContain(`/${s.id}/`);

    expect((await f.call('DELETE', '/api/gyms/memorial/follow', undefined, s.cookie)).status).toBe(200);
    sendPush.mockClear();
    publish('m2', chi(11, 10, 26), MEMORIAL);
    await tick(chi(11, 10, 26));
    await tick(chi(12, 0, 26));
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('a player with no home gym who follows one gym gets that gym only', async () => {
    const s = await follow('Pat');
    f.db.exec(`update players set home_gym_id = null, push_baseline_at = 1 where id = '${s.id}'`);
    subscribe(s.id);
    await f.call('PUT', '/api/gyms/memorial/follow', undefined, s.cookie);
    publish('s1', chi(11, 10));
    publish('m1', chi(11, 10), MEMORIAL);
    await tick(chi(11, 10));
    await tick(chi(12));
    const theirs = sendPush.mock.calls.filter(([, sub]) => sub.endpoint.includes(`/${s.id}/`)).map(([, , p]) => p.body);
    expect(theirs).toEqual(['New set on Memorial Wall at Memorial City: 2 climbs']);
  });
});

describe('fix wave', () => {
  it('keeps a ready record for 16 days, and the inbox row does not move', async () => {
    publish('s1', chi(12) - 14.5 * 24 * HOUR);
    f.db.exec(`insert into new_set_ready (set_id, ready_at) values ('s1', ${chi(12) - 14.5 * 24 * HOUR})`);
    await tick(chi(12));
    expect(ready()).toEqual([{ set_id: 's1', ready_at: chi(12) - 14.5 * 24 * HOUR }]);
    f.db.exec(`update new_set_ready set ready_at = ${chi(12) - 16.5 * 24 * HOUR}`);
    await tick(chi(12, 10));
    expect(ready()).toEqual([]);
  });

  it('a markReady failure is logged and the rest of the sweep still runs', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('e1', 'sst', 'w1:BASE', 'w1', 'wall', 'BASE', 'lost', 'me', 'ana', ${chi(12) - 60_000})`);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    vi.spyOn(f.env.DB, 'prepare').mockImplementation((q: string) => {
      if (q.includes('AS pending')) throw new Error('d1 down');
      return prepare(q);
    });
    await tick(chi(12));
    expect(error).toHaveBeenCalled();
    expect(pushes().map((p) => p[0])).toEqual(['Ana took The Arch']);
  });

  it('a gym with a bad time zone still sweeps, on the Chicago fallback', async () => {
    f.db.exec(`update gyms set timezone = 'Not/AZone' where id = 'sst'`);
    publish('s1', chi(11, 10));
    await tick(chi(11, 10));
    await tick(chi(12));
    expect(sendPush).toHaveBeenCalledOnce();
  });

  it('a set dated tomorrow does not push at 18:00 today', async () => {
    publish('s1', chi(10), { setDate: chi(10) + 24 * HOUR });
    for (const t of [chi(10, 5), chi(18), chi(19)]) await tick(t);
    expect(sendPush).not.toHaveBeenCalled();
    expect(claims()).toBe(0);
  });

  it('a put-back of a set dated a few days earlier does not push at 18:00', async () => {
    publish('s1', chi(10), { setDate: chi(10) - 3 * 24 * HOUR });
    putBack('s1');
    for (const t of [chi(10, 5), chi(18), chi(19)]) await tick(t);
    expect(sendPush).not.toHaveBeenCalled();
  });
});
