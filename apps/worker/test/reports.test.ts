// Report (C1 safety): 3 distinct reporters hide an item until the owner reviews it on /admin/reports.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminReportsSchema, MeSchema, type LayerStateDTO } from '@vekt/shared';
import { app } from '../src/index';
import { HIDDEN_CREW, HIDDEN_NAME, publicCrewNames, publicNames } from '../src/names';
import { purgeDeleted } from '../src/purge';
import { DAY, HOUR, NOW, addPlayer, fixture, trustReporter, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let forgot: string[][];
let crewChanges: number;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  forgot = [];
  crewChanges = 0;
  const room = {
    getState: async () => ({ layers: [] as LayerStateDTO[], asOf: NOW, version: 1 }),
    crewChanged: async () => void crewChanges++,
    forgetNames: async (ids: string[]) => void forgot.push(ids),
    rebuild: async () => [],
  };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature)
    values ('c1', 's1', 1, 0, 0, 'V3', 3, '#000', 1)`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

/** `fresh`: a brand-new account with no verified send, whose reports don't count toward the hold. */
async function player(name: string, { fresh = false } = {}) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  forgot = []; // the profile save tells the maps; the tests watch only what moderation tells them
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  if (!fresh) trustReporter(f.db, id);
  const { email } = f.db.prepare('select email from user where id = ?').get(id) as { email: string };
  return { cookie, id, email };
}
type P = Awaited<ReturnType<typeof player>>;

const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T;
const report = (by: P, targetType: string, targetId: string, extra: Record<string, unknown> = {}) =>
  call('POST', '/api/reports', { targetType, targetId, reason: 'harassment', ...extra }, by.cookie);
const nameOf = async (id: string) => (await publicNames(f.env.DB, [id])).get(id);
const held = (type: string, id: string) =>
  f.db.prepare('select count(*) n from moderation_holds where target_type = ? and target_id = ? and resolved_at is null').get(type, id) as { n: number };
const owner = async (p: P) => {
  (f.env as { OWNER_EMAILS?: string }).OWNER_EMAILS = ` other@example.invalid , ${p.email.toUpperCase()} `;
  return p;
};
type AdminList = { items: { targetType: string; targetId: string; label: string; held: boolean; reports: { reason: string; note: string | null; at: number }[] }[] };
const adminList = async (p: P) => json<AdminList>(await call('GET', '/api/admin/reports', undefined, p.cookie));
const resolve = (p: P, targetType: string, targetId: string, action: string) =>
  call('POST', '/api/admin/reports/resolve', { targetType, targetId, action }, p.cookie);
const me = async (p: P) => MeSchema.parse(await json(await call('GET', '/api/me', undefined, p.cookie)));

/** Three distinct reporters against `target`. */
async function threeReports(type: string, target: string) {
  const reporters = [await player('Ada'), await player('Bo'), await player('Cy')];
  for (const r of reporters) expect((await report(r, type, target)).status).toBe(200);
  return reporters;
}

describe('reports', () => {
  it('third distinct reporter hides the player as A climber', async () => {
    const t = await player('Troll');
    const [a, b, c] = [await player('Ada'), await player('Bo'), await player('Cy')];
    const res = await report(a, 'player', t.id, { reason: 'spam', note: 'ads in the name' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    await report(b, 'player', t.id);
    expect(await nameOf(t.id)).toBe('Troll');
    expect(held('player', t.id).n).toBe(0);
    expect(forgot).toEqual([]);

    await report(c, 'player', t.id);
    expect(held('player', t.id).n).toBe(1);
    expect(await nameOf(t.id)).toBe(HIDDEN_NAME);
    expect(forgot).toEqual([[t.id]]);

    // You see what you reported; the reported player is never told.
    expect(await json(await call('GET', '/api/reports/mine', undefined, a.cookie))).toEqual({ items: [{ targetType: 'player', targetId: t.id }] });
    expect(await json(await call('GET', '/api/reports/mine', undefined, t.cookie))).toEqual({ items: [] });
    const tMe = await me(t);
    expect(tMe.displayName).toBe('Troll');
    expect(tMe.nameReset).toBe(false);
  });

  it('three new accounts are heard but hide nothing: only week-old accounts with a verified send count', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    const fresh = [await player('N1', { fresh: true }), await player('N2', { fresh: true }), await player('N3', { fresh: true })];
    for (const r of fresh) expect((await report(r, 'player', t.id)).status).toBe(200);
    expect(f.db.prepare('select count(*) n from reports').get()).toEqual({ n: 3 });
    expect(held('player', t.id).n).toBe(0);
    expect((await adminList(own)).items[0]).toMatchObject({ targetType: 'player', targetId: t.id, held: false });
    // Old enough but no verified send, or a verified send but too new: still nothing.
    const old = await player('Old', { fresh: true });
    f.db.prepare('update players set created_at = ? where id = ?').run(NOW - 8 * DAY, old.id);
    const unverified = await player('Unverified', { fresh: true });
    f.db.prepare('update players set created_at = ? where id = ?').run(NOW - 8 * DAY, unverified.id);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('au', 'cu', '${unverified.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'unverified', 0)`);
    const quick = await player('Quick', { fresh: true });
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('aq', 'cq', '${quick.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
    for (const r of [old, unverified, quick]) expect((await report(r, 'player', t.id)).status).toBe(200);
    expect(held('player', t.id).n).toBe(0);
    // Three that count hide it.
    await threeReports('player', t.id);
    expect(held('player', t.id).n).toBe(1);
  });

  it('a week-old account whose only send is at a game-off gym counts toward the hold', async () => {
    const t = await player('Troll');
    const [a, b] = [await player('Ada'), await player('Bo')];
    const off = await player('Off', { fresh: true });
    f.db.prepare('update players set created_at = ? where id = ?').run(NOW - 8 * DAY, off.id);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
      values ('ao', 'co', '${off.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'unverified', 0, 'game_off')`);
    for (const r of [a, b, off]) expect((await report(r, 'player', t.id)).status).toBe(200);
    expect(held('player', t.id).n).toBe(1);
  });

  it('a week-old account whose only verified send was deleted does not count', async () => {
    const t = await player('Troll');
    const [a, b] = [await player('Ada'), await player('Bo')];
    const gone = await player('Gone', { fresh: true });
    f.db.prepare('update players set created_at = ? where id = ?').run(NOW - 8 * DAY, gone.id);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('ag', 'cg', '${gone.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('ag', '${gone.id}', 'cg', ${NOW - 1})`);
    for (const r of [a, b, gone]) expect((await report(r, 'player', t.id)).status).toBe(200);
    expect(held('player', t.id).n).toBe(0);
  });

  it('a suspended player cannot report', async () => {
    const t = await player('Troll');
    const s = await player('Sus');
    f.db.prepare('update players set suspended_until = ? where id = ?').run(NOW + DAY, s.id);
    const res = await report(s, 'player', t.id);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'suspended' });
    expect(f.db.prepare('select count(*) n from reports').get()).toEqual({ n: 0 });
  });

  it('a second report by the same player does not count', async () => {
    const t = await player('Troll');
    const a = await player('Ada');
    const b = await player('Bo');
    expect((await report(a, 'player', t.id)).status).toBe(200);
    expect((await report(a, 'player', t.id, { reason: 'hate' })).status).toBe(200);
    expect((await report(a, 'player', t.id)).status).toBe(200);
    expect((await report(b, 'player', t.id)).status).toBe(200);
    expect(f.db.prepare('select count(*) n from reports').get()).toEqual({ n: 2 });
    expect(held('player', t.id).n).toBe(0);
    expect(await nameOf(t.id)).toBe('Troll');
  });

  it('reporting yourself is 400', async () => {
    const a = await player('Ada');
    expect((await report(a, 'player', a.id)).status).toBe(400);
    const { id: crewId } = await json<{ id: string }>(await call('POST', '/api/crews', { name: 'Crux Club' }, a.cookie));
    expect((await report(a, 'crew', crewId)).status).toBe(400);
    f.db.exec(`update climbs set fa_user_id = '${a.id}', fa_name = 'Sunday Drive', fa_at = ${NOW - HOUR} where id = 'c1'`);
    expect((await report(a, 'fa', 'c1')).status).toBe(400);
    expect(f.db.prepare('select count(*) n from reports').get()).toEqual({ n: 0 });
  });

  it('rejects a long note, an unknown reason and a target that does not exist', async () => {
    const a = await player('Ada');
    const t = await player('Troll');
    expect((await report(a, 'player', t.id, { reason: 'other', note: 'x'.repeat(201) })).status).toBe(400);
    expect((await report(a, 'player', t.id, { reason: 'rude' })).status).toBe(400);
    expect((await report(a, 'wall', 'w1')).status).toBe(400);
    expect((await report(a, 'player', 'nobody')).status).toBe(404);
    expect((await report(a, 'crew', 'no-crew')).status).toBe(404);
    expect((await report(a, 'fa', 'c1')).status).toBe(404); // a climb with no FA name has nothing to report
    expect((await report(a, 'player', t.id, { reason: 'other', note: 'x'.repeat(200) })).status).toBe(200);
    expect((await call('POST', '/api/reports', { targetType: 'player', targetId: t.id, reason: 'spam' })).status).toBe(401);
  });

  it('21st report in a day is 429', async () => {
    const a = await player('Ada');
    for (let i = 0; i < 22; i++) addPlayer(f.db, `t${i}`);
    // 19 in the last 24 hours, and one older that no longer counts.
    for (let i = 0; i < 20; i++) {
      const at = i === 0 ? NOW - 25 * HOUR : NOW - HOUR;
      f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('r${i}', '${a.id}', 'player', 't${i}', 'spam', ${at})`);
    }
    expect((await report(a, 'player', 't20')).status).toBe(200); // the 20th in the window
    expect((await report(a, 'player', 't20')).status).toBe(200); // a duplicate is not a new report
    expect((await report(a, 'player', 't21')).status).toBe(429);
    expect(f.db.prepare('select count(*) n from reports where reporter_id = ?').get(a.id)).toEqual({ n: 21 });
  });

  it('admin routes are 404 for a non-owner', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const env = f.env as { OWNER_EMAILS?: string };
    // No owner list at all, then an empty one, then a list without them.
    for (const list of [undefined, '', ' , ', 'someone@example.invalid']) {
      env.OWNER_EMAILS = list;
      expect((await call('GET', '/api/admin/reports', undefined, a.cookie)).status).toBe(404);
      expect((await resolve(a, 'player', b.id, 'keep')).status).toBe(404);
    }
    env.OWNER_EMAILS = a.email;
    expect((await call('GET', '/api/admin/reports')).status).toBe(404); // signed out
    expect((await call('GET', '/api/admin/reports', undefined, b.cookie)).status).toBe(404);
    expect((await call('GET', '/api/admin/reports', undefined, a.cookie)).status).toBe(200);
  });

  it('lists open items newest first with their reports and the real name', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    await threeReports('player', t.id);
    vi.setSystemTime(NOW + HOUR);
    const d = await player('Di');
    const { id: crewId } = await json<{ id: string }>(await call('POST', '/api/crews', { name: 'Bad Crew' }, t.cookie));
    expect((await report(d, 'crew', crewId, { reason: 'other', note: 'rude name' })).status).toBe(200);

    const list = await adminList(own);
    expect(list.items.map((i) => [i.targetType, i.label, i.held, i.reports.length])).toEqual([
      ['crew', 'Bad Crew', false, 1],
      ['player', 'Troll', true, 3],
    ]);
    expect(list.items[0]!.reports).toEqual([{ reason: 'other', note: 'rude name', at: NOW + HOUR }]);
  });

  it('keep unhides and clears', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    await threeReports('player', t.id);
    expect(await nameOf(t.id)).toBe(HIDDEN_NAME);
    forgot = [];

    expect((await resolve(own, 'player', t.id, 'keep')).status).toBe(200);
    expect(await nameOf(t.id)).toBe('Troll');
    expect(held('player', t.id).n).toBe(0);
    // The reports stay as history; the hold records the review.
    expect(f.db.prepare('select count(*) n from reports').get()).toEqual({ n: 3 });
    expect(f.db.prepare('select resolution, resolved_at from moderation_holds where target_id = ?').get(t.id)).toEqual({ resolution: 'keep', resolved_at: NOW });
    expect(forgot).toEqual([[t.id]]);
    expect((await adminList(own)).items).toEqual([]);

    // A fresh three reports hide it again.
    vi.setSystemTime(NOW + HOUR);
    await report(await player('Di'), 'player', t.id);
    await report(await player('Ed'), 'player', t.id);
    await report(await player('Flo'), 'player', t.id);
    expect(await nameOf(t.id)).toBe(HIDDEN_NAME);
  });

  it('keep sticks: the same three reporting again do not hide it', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    const reporters = await threeReports('player', t.id);
    expect((await resolve(own, 'player', t.id, 'keep')).status).toBe(200);

    vi.setSystemTime(NOW + HOUR);
    for (const r of reporters) expect(await json(await report(r, 'player', t.id))).toEqual({ ok: true });
    expect(await nameOf(t.id)).toBe('Troll');
    expect(held('player', t.id).n).toBe(0);
    expect((await adminList(own)).items).toEqual([]);
    // Each still sees what they reported hidden, for them.
    const mine = await json<{ items: { targetId: string }[] }>(await call('GET', '/api/reports/mine', undefined, reporters[0]!.cookie));
    expect(mine.items).toEqual([{ targetType: 'player', targetId: t.id }]);
  });

  it('after a keep only new reporters count, three again, and the list shows only their reports', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    const [ada] = await threeReports('player', t.id);
    expect((await resolve(own, 'player', t.id, 'keep')).status).toBe(200);

    vi.setSystemTime(NOW + HOUR);
    await report(await player('Di'), 'player', t.id, { reason: 'spam' });
    await report(await player('Ed'), 'player', t.id, { reason: 'spam' });
    await report(ada!, 'player', t.id);
    expect(await nameOf(t.id)).toBe('Troll'); // two new reporters and one already reviewed
    const open = (await adminList(own)).items;
    expect(open.map((i) => [i.targetId, i.held, i.reports.map((r) => r.reason)])).toEqual([[t.id, false, ['spam', 'spam']]]);

    await report(await player('Flo'), 'player', t.id, { reason: 'spam' });
    expect(await nameOf(t.id)).toBe(HIDDEN_NAME);
    expect((await adminList(own)).items.map((i) => [i.held, i.reports.length])).toEqual([[true, 3]]);

    // A second keep: the three newer reporters are now reviewed too.
    expect((await resolve(own, 'player', t.id, 'keep')).status).toBe(200);
    expect(await nameOf(t.id)).toBe('Troll');
    expect((await adminList(own)).items).toEqual([]);
  });

  it('keeping an item that was never hidden records the review and clears it from the list', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    await report(await player('Ada'), 'player', t.id);
    expect((await adminList(own)).items).toHaveLength(1);
    expect((await resolve(own, 'player', t.id, 'keep')).status).toBe(200);
    expect((await adminList(own)).items).toEqual([]);
    expect(held('player', t.id).n).toBe(0);
    expect(await nameOf(t.id)).toBe('Troll');
  });

  it('a keep does not reset the daily report limit', async () => {
    const a = await player('Ada');
    const own = await owner(await player('Boss'));
    for (let i = 0; i < 21; i++) addPlayer(f.db, `t${i}`);
    for (let i = 0; i < 20; i++) {
      f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('r${i}', '${a.id}', 'player', 't${i}', 'spam', ${NOW - HOUR})`);
    }
    for (let i = 0; i < 5; i++) expect((await resolve(own, 'player', `t${i}`, 'keep')).status).toBe(200);
    expect((await report(a, 'player', 't20')).status).toBe(429);
  });

  it('remove and suspend keep the reports as history and close the item', async () => {
    const t = await player('Troll');
    const u = await player('Util');
    const own = await owner(await player('Boss'));
    const reporters = await threeReports('player', t.id);
    for (const r of reporters) await report(r, 'player', u.id);
    expect((await resolve(own, 'player', t.id, 'remove')).status).toBe(200);
    expect((await resolve(own, 'player', u.id, 'suspend7')).status).toBe(200);
    expect(f.db.prepare('select count(*) n from reports').get()).toEqual({ n: 6 });
    expect(f.db.prepare('select target_id, resolution from moderation_holds order by resolution').all()).toEqual([
      { target_id: t.id, resolution: 'remove' },
      { target_id: u.id, resolution: 'suspend7' },
    ]);
    expect((await adminList(own)).items).toEqual([]);
    vi.setSystemTime(NOW + HOUR);
    for (const r of reporters) await report(r, 'player', t.id);
    expect(held('player', t.id).n).toBe(0);
  });

  it('remove resets the name and sets name_reset', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    await threeReports('player', t.id);
    forgot = [];

    expect((await resolve(own, 'player', t.id, 'remove')).status).toBe(200);
    const row = f.db.prepare('select display_name, name_reset, suspended_until from players where id = ?').get(t.id) as {
      display_name: string;
      name_reset: number;
      suspended_until: number | null;
    };
    expect(row.display_name).toMatch(/^Climber-\d{4}$/);
    expect(row.name_reset).toBe(1);
    expect(row.suspended_until).toBeNull();
    expect(await nameOf(t.id)).toBe(row.display_name);
    expect(forgot).toEqual([[t.id]]);
    expect((await me(t)).nameReset).toBe(true);

    // Picking a new name clears it.
    expect((await call('POST', '/api/me/profile', { displayName: 'Nice Name', birthYear: 1990 }, t.cookie)).status).toBe(200);
    expect((await me(t)).nameReset).toBe(false);
  });

  it('a suspended player cannot save a name', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    await threeReports('player', t.id);
    expect((await resolve(own, 'player', t.id, 'suspend7')).status).toBe(200);
    const { suspended_until } = f.db.prepare('select suspended_until from players where id = ?').get(t.id) as { suspended_until: number };
    expect(suspended_until).toBe(NOW + 7 * DAY);

    const suspended = { status: 403, body: { error: 'suspended' } };
    const shape = async (r: Response) => ({ status: r.status, body: await r.json() });
    expect(await shape(await call('POST', '/api/me/profile', { displayName: 'New Name', birthYear: 1990 }, t.cookie))).toEqual(suspended);
    expect(await shape(await call('POST', '/api/crews', { name: 'Fresh Crew' }, t.cookie))).toEqual(suspended);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('as1', 'cl1', '${t.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
    expect(await shape(await call('POST', '/api/fa-name', { climbId: 'c1', name: 'Fresh Line' }, t.cookie))).toEqual(suspended);
    // While suspended the app doesn't ask for a new name; it can't be saved yet.
    expect((await me(t)).nameReset).toBe(false);

    // Once the 7 days are up the name can be picked again.
    f.db.exec(`update players set suspended_until = ${NOW - 1} where id = '${t.id}'`);
    expect((await me(t)).nameReset).toBe(true);
    expect((await call('POST', '/api/me/profile', { displayName: 'New Name', birthYear: 1990 }, t.cookie)).status).toBe(200);
    expect((await call('POST', '/api/fa-name', { climbId: 'c1', name: 'Fresh Line' }, t.cookie)).status).toBe(200);
  });

  it('suspend for good lasts forever', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    await threeReports('player', t.id);
    expect((await resolve(own, 'player', t.id, 'suspend_forever')).status).toBe(200);
    expect(f.db.prepare('select suspended_until from players where id = ?').get(t.id)).toEqual({ suspended_until: 8.64e15 });
    expect((await call('POST', '/api/me/profile', { displayName: 'New Name', birthYear: 1990 }, t.cookie)).status).toBe(403);
    expect((await me(t)).nameReset).toBe(false);
  });

  it('a held crew reads as A crew; remove renames it and the members are refreshed', async () => {
    const t = await player('Troll');
    const mate = await player('Mate');
    const own = await owner(await player('Boss'));
    const { id: crewId, inviteCode } = await json<{ id: string; inviteCode: string }>(await call('POST', '/api/crews', { name: 'Bad Crew' }, t.cookie));
    await call('POST', '/api/crews/join', { inviteCode }, mate.cookie);
    crewChanges = 0;
    await threeReports('crew', crewId);
    expect((await publicCrewNames(f.env.DB, [crewId])).get(crewId)).toBe(HIDDEN_CREW);
    expect(forgot.map((ids) => [...ids].sort())).toEqual([[t.id, mate.id].sort()]);
    expect(crewChanges).toBe(1);

    // Its own members still see the real name, as private names show to crewmates; nobody is told.
    for (const m of [t, mate]) expect((await json<{ name: string }>(await call('GET', '/api/crews/mine', undefined, m.cookie))).name).toBe('Bad Crew');

    expect((await resolve(own, 'crew', crewId, 'remove')).status).toBe(200);
    expect((await publicCrewNames(f.env.DB, [crewId])).get(crewId)).toMatch(/^Crew-\d{4}$/);
    expect(crewChanges).toBe(2);
  });

  it('a held FA name reads as no name; remove clears it and refreshes the FA owner', async () => {
    const t = await player('Troll');
    const own = await owner(await player('Boss'));
    f.db.exec(`update climbs set fa_user_id = '${t.id}', fa_name = 'Rude Line', fa_at = ${NOW - HOUR} where id = 'c1'`);
    await threeReports('fa', 'c1');
    expect(forgot).toEqual([[t.id]]);
    expect((await adminList(own)).items[0]).toMatchObject({ targetType: 'fa', targetId: 'c1', label: 'Rude Line', held: true });

    // In the crew feed the namer still sees their FA; a crewmate doesn't.
    const mate = await player('Mate');
    const { inviteCode } = await json<{ inviteCode: string }>(await call('POST', '/api/crews', { name: 'Good Crew' }, t.cookie));
    await call('POST', '/api/crews/join', { inviteCode }, mate.cookie);
    type Feed = { feed: { targetType: string; targetId: string; label: string }[] };
    const faItems = async (p: P) =>
      (await json<Feed>(await call('GET', '/api/crews/mine', undefined, p.cookie))).feed.filter((i) => i.targetType === 'fa').map((i) => i.label);
    expect(await faItems(t)).toEqual(['Rude Line']);
    expect(await faItems(mate)).toEqual([]);

    expect((await resolve(own, 'fa', 'c1', 'remove')).status).toBe(200);
    expect(f.db.prepare('select fa_user_id, fa_name from climbs where id = ?').get('c1')).toEqual({ fa_user_id: t.id, fa_name: null });
    expect(forgot.at(-1)).toEqual([t.id]);
  });

  it('the purge removes reports and holds that target the purged player', async () => {
    const t = await player('Troll');
    f.db.exec(`update climbs set fa_user_id = '${t.id}', fa_name = 'Rude Line', fa_at = ${NOW - HOUR} where id = 'c1'`);
    await threeReports('player', t.id);
    for (const r of [await player('Di'), await player('Ed'), await player('Flo')]) await report(r, 'fa', 'c1');
    const { id: crewId } = await json<{ id: string }>(await call('POST', '/api/crews', { name: 'Bad Crew' }, t.cookie));
    for (const r of [await player('Gus'), await player('Hal'), await player('Ivy')]) await report(r, 'crew', crewId);
    expect(f.db.prepare('select count(*) n from moderation_holds').get()).toEqual({ n: 3 });

    f.db.exec(`update players set deleted_at = ${NOW - 31 * DAY} where id = '${t.id}'`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(f.db.prepare('select count(*) n from reports').get()).toEqual({ n: 0 });
    expect(f.db.prepare('select count(*) n from moderation_holds').get()).toEqual({ n: 0 });
  });
});

describe('reporting a comment', () => {
  const DAY_OF = '2026-11-18'; // NOW is 12:00 Chicago
  /** A session by `host` with one scored send, and a comment on it by `author`. */
  function commented(host: P, author: P) {
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('as-${host.id}', 'cl-${host.id}', '${host.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
    f.db.exec(`insert into session_comments (id, owner_id, gym_slug, day, author_id, body, created_at)
      values ('cm1', '${host.id}', 'sst', '${DAY_OF}', '${author.id}', 'rude words', ${NOW - 1000})`);
    return `/api/sessions/${host.id}/sst/${DAY_OF}`;
  }
  const bodies = async (viewer: P, url: string) =>
    ((await json<{ comments: { body: string }[] }>(await call('GET', url, undefined, viewer.cookie))).comments).map((k) => k.body);

  it('a report is accepted and the reporter no longer sees the comment', async () => {
    const host = await player('Host');
    const troll = await player('Troll');
    const a = await player('Ada');
    const url = commented(host, troll);
    expect(await bodies(a, url)).toEqual(['rude words']);
    expect((await report(a, 'comment', 'cm1')).status).toBe(200);
    expect(await json(await call('GET', '/api/reports/mine', undefined, a.cookie))).toEqual({ items: [{ targetType: 'comment', targetId: 'cm1' }] });
    expect(await bodies(a, url)).toEqual([]);
    expect(await bodies(host, url)).toEqual(['rude words']);
    expect((await report(a, 'comment', 'nope')).status).toBe(404);
  });

  it('three reporters hide it for everyone but its author', async () => {
    const host = await player('Host');
    const troll = await player('Troll');
    const other = await player('Other');
    const url = commented(host, troll);
    await threeReports('comment', 'cm1');
    expect(held('comment', 'cm1').n).toBe(1);
    expect(await bodies(host, url)).toEqual([]);
    expect(await bodies(other, url)).toEqual([]);
    expect(await bodies(troll, url)).toEqual(['rude words']);
  });

  it('Remove deletes the comment; Keep leaves it and lifts the hold', async () => {
    const host = await player('Host');
    const troll = await player('Troll');
    const own = await owner(await player('Boss'));
    const url = commented(host, troll);
    await threeReports('comment', 'cm1');
    expect((await adminList(own)).items[0]).toMatchObject({ targetType: 'comment', targetId: 'cm1', label: 'rude words', held: true });
    expect((await resolve(own, 'comment', 'cm1', 'keep')).status).toBe(200);
    expect(await bodies(host, url)).toEqual(['rude words']);
    expect((await resolve(own, 'comment', 'cm1', 'remove')).status).toBe(200);
    expect(f.db.prepare('select count(*) n from session_comments').get()).toEqual({ n: 0 });
    expect(await bodies(host, url)).toEqual([]);
  });

  it('reporting your own comment is 400 self', async () => {
    const host = await player('Host');
    const troll = await player('Troll');
    commented(host, troll);
    const res = await report(troll, 'comment', 'cm1');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'self' });
  });
});

describe('reporting a beta clip', () => {
  /** A clip by `by` on c1 (made yellow, V4), with its video and poster objects. */
  function clipBy(by: P, id = 'k1') {
    f.db.exec(`update climbs set grade_label = 'V4', hold_color = '#fffd38' where id = 'c1'`);
    f.db.exec(`insert into beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at)
      values ('${id}', '${by.id}', 'c1', 'sst', 'send', 5000, 10, 'video/mp4', 1, ${NOW})`);
    f.r2.set(`beta/${id}.mp4`, { bytes: new Uint8Array(10), contentType: 'video/mp4' } as never);
    f.r2.set(`beta/${id}.jpg`, { bytes: new Uint8Array(10), contentType: 'image/jpeg' } as never);
  }
  const listed = async (viewer: P) =>
    ((await json<{ clips: { id: string }[] }>(await call('GET', '/api/beta/climbs/c1', undefined, viewer.cookie))).clips).map((k) => k.id);
  const counted = async (viewer: P) =>
    (await json<{ counts: Record<string, number> }>(await call('GET', '/api/beta/counts?climbs=c1', undefined, viewer.cookie))).counts.c1 ?? 0;

  it('three reporters hide a clip from list and counts; reporter sees it hidden at once after one report', async () => {
    const lena = await player('Lena');
    const other = await player('Other');
    clipBy(lena);
    const [a, b, c] = [await player('Ada'), await player('Bo'), await player('Cy')];
    expect(await listed(a)).toEqual(['k1']);
    expect((await report(a, 'clip', 'k1')).status).toBe(200);
    expect(await listed(a)).toEqual([]);
    expect(await counted(a)).toBe(0);
    expect(await listed(other)).toEqual(['k1']);
    expect(held('clip', 'k1').n).toBe(0);
    await report(b, 'clip', 'k1');
    await report(c, 'clip', 'k1');
    expect(held('clip', 'k1').n).toBe(1);
    expect(await listed(other)).toEqual([]);
    expect(await counted(other)).toBe(0);
    expect(await listed(lena)).toEqual(['k1']); // their own view is unaffected
    expect(await counted(lena)).toBe(1);
    expect((await report(lena, 'clip', 'k1')).status).toBe(400);
    expect((await report(a, 'clip', 'nope')).status).toBe(404);
  });

  it("admin label reads 'V4 Yellow · The Arch clip by Lena'", async () => {
    const lena = await player('Lena');
    const own = await owner(await player('Boss'));
    clipBy(lena);
    await threeReports('clip', 'k1');
    expect((await adminList(own)).items[0]).toMatchObject({ targetType: 'clip', targetId: 'k1', label: 'V4 Yellow · The Arch clip by Lena', held: true });
  });

  it('admin item for a clip carries a signed video link, only while the bucket is bound', async () => {
    const lena = await player('Lena');
    const own = await owner(await player('Boss'));
    clipBy(lena);
    await threeReports('clip', 'k1');
    const item = (await adminList(own)).items[0] as { mediaUrl?: string };
    expect(item.mediaUrl).toMatch(/^\/api\/beta\/media\/k1\/video\?exp=\d+&sig=/);
    expect((await app.request(`${ORIGIN}${item.mediaUrl}`, {}, f.env)).status).toBe(200); // held, and still watchable by the owner
    // Not for other kinds of item.
    await threeReports('player', lena.id);
    const items = (await adminList(own)).items as { targetType: string; mediaUrl?: string }[];
    expect(items.find((i) => i.targetType === 'player')?.mediaUrl).toBeUndefined();
    delete (f.env as { BETA?: unknown }).BETA;
    expect(((await adminList(own)).items as { mediaUrl?: string }[]).every((i) => i.mediaUrl === undefined)).toBe(true);
  });

  it('admin remove deletes row and objects; keep leaves them and unhides', async () => {
    const lena = await player('Lena');
    const other = await player('Other');
    const own = await owner(await player('Boss'));
    clipBy(lena);
    await threeReports('clip', 'k1');
    expect((await resolve(own, 'clip', 'k1', 'keep')).status).toBe(200);
    expect(await listed(other)).toEqual(['k1']);
    expect(f.r2.size).toBe(2);
    expect((await resolve(own, 'clip', 'k1', 'remove')).status).toBe(200);
    expect(f.db.prepare('select count(*) n from beta_clips').get()).toEqual({ n: 0 });
    expect(f.r2.size).toBe(0);
  });

  it('suspending from a clip report suspends the climber', async () => {
    const lena = await player('Lena');
    const own = await owner(await player('Boss'));
    clipBy(lena);
    await threeReports('clip', 'k1');
    expect((await resolve(own, 'clip', 'k1', 'suspend7')).status).toBe(200);
    expect(f.db.prepare('select suspended_until from players where id = ?').get(lena.id)).toEqual({ suspended_until: NOW + 7 * DAY });
  });
  it('stores a climb report with a note, lists it under mine, and never holds the climb', async () => {
    const [a, b, c, d] = [await player('Ana'), await player('Ben'), await player('Cy'), await player('Di')];
    const res = await report(a, 'climb', 'c1', { reason: 'loose_hold', note: 'Second hold spins' });
    expect(res.status).toBe(200);
    expect(f.db.prepare('select reason, note from reports where reporter_id = ? and target_id = ?').get(a.id, 'c1')).toEqual({ reason: 'loose_hold', note: 'Second hold spins' });
    expect(await json(await call('GET', '/api/reports/mine', undefined, a.cookie))).toEqual({ items: [{ targetType: 'climb', targetId: 'c1' }] });
    for (const p of [b, c, d]) expect((await report(p, 'climb', 'c1', { reason: 'safety' })).status).toBe(200);
    expect(held('climb', 'c1')).toEqual({ n: 0 });
    // a repeat is thanked and counts for nothing
    expect((await report(a, 'climb', 'c1', { reason: 'other' })).status).toBe(200);
    expect(f.db.prepare('select count(*) n from reports where target_id = ?').get('c1')).toEqual({ n: 4 });
  });

  it('a later climb report replaces the earlier one once it was reviewed, and reopens it', async () => {
    const a = await player('Ana');
    const own = await owner(await player('Boss'));
    await report(a, 'climb', 'c1', { reason: 'loose_hold', note: 'first' });
    await resolve(own, 'climb', 'c1', 'keep');
    expect((await adminList(own)).items).toHaveLength(0);
    vi.setSystemTime(NOW + 1000);
    expect((await report(a, 'climb', 'c1', { reason: 'broken_hold', note: 'second' })).status).toBe(200);
    expect(f.db.prepare('select count(*) n from reports where target_id = ?').get('c1')).toEqual({ n: 1 });
    expect(f.db.prepare('select reason, note, created_at from reports where reporter_id = ?').get(a.id)).toEqual({ reason: 'broken_hold', note: 'second', created_at: NOW + 1000 });
    const list = await adminList(own);
    expect(list.items).toHaveLength(1);
    expect(list.items[0]!.reports[0]!.reason).toBe('broken_hold');
  });

  it('a later climb report replaces one older than a day, but not a recent unreviewed one', async () => {
    const a = await player('Ana');
    await report(a, 'climb', 'c1', { reason: 'loose_hold' });
    vi.setSystemTime(NOW + HOUR);
    await report(a, 'climb', 'c1', { reason: 'broken_hold' });
    expect(f.db.prepare('select reason from reports where reporter_id = ?').get(a.id)).toEqual({ reason: 'loose_hold' });
    vi.setSystemTime(NOW + DAY + HOUR);
    await report(a, 'climb', 'c1', { reason: 'broken_hold' });
    expect(f.db.prepare('select reason from reports where reporter_id = ?').get(a.id)).toEqual({ reason: 'broken_hold' });
  });

  it('refuses a person reason on a climb, a climb reason on a person, and a climb that does not exist', async () => {
    const a = await player('Ana');
    const b = await player('Ben');
    expect((await report(a, 'climb', 'c1', { reason: 'harassment' })).status).toBe(400);
    expect((await report(a, 'player', b.id, { reason: 'loose_hold' })).status).toBe(400);
    expect((await report(a, 'climb', 'nope', { reason: 'loose_hold' })).status).toBe(404);
  });

  it('shows a climb report to the owner with the grade, colour and wall, and a keep closes it', async () => {
    const a = await player('Ana');
    const own = await owner(await player('Boss'));
    await report(a, 'climb', 'c1', { reason: 'broken_hold' });
    const list = await adminList(own);
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ targetType: 'climb', targetId: 'c1', held: false });
    expect(list.items[0]!.label).toContain('V3');
    expect(list.items[0]!.reports[0]!.reason).toBe('broken_hold');
    expect((await resolve(own, 'climb', 'c1', 'keep')).status).toBe(200);
    expect((await adminList(own)).items).toHaveLength(0);
  });
  it('a climb report can only be kept: remove and suspend are 400 and record nothing', async () => {
    const a = await player('Ana');
    const own = await owner(await player('Boss'));
    await report(a, 'climb', 'c1', { reason: 'loose_hold' });
    for (const action of ['remove', 'suspend7', 'suspend_forever']) expect((await resolve(own, 'climb', 'c1', action)).status).toBe(400);
    expect(f.db.prepare('select count(*) n from moderation_holds where target_id = ?').get('c1')).toEqual({ n: 0 });
    expect((await adminList(own)).items).toHaveLength(1);
  });
});

describe('reporting a climb comment', () => {
  /** A live climb c1 with one comment, cm1, by `author`. */
  function commented(author: P) {
    f.db.exec(`insert into climb_comments (id, climb_id, author_id, parent_id, body, created_at) values ('kc1', 'c1', '${author.id}', null, 'rude words', ${NOW - 1000})`);
  }
  const bodies = async (viewer: P) =>
    ((await json<{ items: { body: string }[] }>(await call('GET', '/api/climbs/c1/comments', undefined, viewer.cookie))).items).map((k) => k.body);

  it('a report is accepted, the reporter stops seeing it, others still do', async () => {
    const troll = await player('Troll');
    const a = await player('Ada');
    const other = await player('Other');
    commented(troll);
    expect(await bodies(a)).toEqual(['rude words']);
    expect((await report(a, 'climb_comment', 'kc1')).status).toBe(200);
    expect(await json(await call('GET', '/api/reports/mine', undefined, a.cookie))).toEqual({ items: [{ targetType: 'climb_comment', targetId: 'kc1' }] });
    expect(await bodies(a)).toEqual([]);
    expect(await bodies(other)).toEqual(['rude words']);
    expect((await report(a, 'climb_comment', 'nope')).status).toBe(404);
  });

  it('three reporters open a hold and it leaves other viewers\' lists; its author still sees it', async () => {
    const troll = await player('Troll');
    const other = await player('Other');
    commented(troll);
    await threeReports('climb_comment', 'kc1');
    expect(held('climb_comment', 'kc1').n).toBe(1);
    expect(await bodies(other)).toEqual([]);
    expect(await bodies(troll)).toEqual(['rude words']);
  });

  it('reporting your own comment is 400 self', async () => {
    const troll = await player('Troll');
    commented(troll);
    const res = await report(troll, 'climb_comment', 'kc1');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'self' });
  });

  it('a climb reason on a climb comment is refused', async () => {
    const troll = await player('Troll');
    const a = await player('Ada');
    commented(troll);
    expect((await report(a, 'climb_comment', 'kc1', { reason: 'loose_hold' })).status).toBe(400);
  });

  it('suspend7 still suspends the author after the comment was soft-deleted', async () => {
    const troll = await player('Troll');
    const own = await owner(await player('Boss'));
    commented(troll);
    await threeReports('climb_comment', 'kc1');
    f.db.exec("update climb_comments set deleted_at = " + NOW + ", body = '' where id = 'kc1'");
    expect((await resolve(own, 'climb_comment', 'kc1', 'suspend7')).status).toBe(200);
    const row = f.db.prepare('select suspended_until from players where id = ?').get(troll.id) as { suspended_until: number | null };
    expect(row.suspended_until).toBeGreaterThan(0);
  });

  it('the owner sees the body; Remove soft-deletes it, Keep lifts the hold', async () => {
    const troll = await player('Troll');
    const other = await player('Other');
    const own = await owner(await player('Boss'));
    commented(troll);
    await threeReports('climb_comment', 'kc1');
    expect((await adminList(own)).items[0]).toMatchObject({ targetType: 'climb_comment', targetId: 'kc1', label: 'rude words', held: true });
    expect((await resolve(own, 'climb_comment', 'kc1', 'keep')).status).toBe(200);
    expect(await bodies(other)).toEqual(['rude words']);
    expect((await resolve(own, 'climb_comment', 'kc1', 'remove')).status).toBe(200);
    expect(f.db.prepare("select body, deleted_at is not null as gone from climb_comments where id = 'kc1'").get()).toEqual({ body: '', gone: 1 });
    expect(await bodies(other)).toEqual([]);
    expect(await bodies(troll)).toEqual([]);
  });
});

describe('reporting a gym post', () => {
  /** A post gp1 at SST by `author`, and `staffer` as staff there. */
  function posted(author: P) {
    f.db.exec(`insert into gym_posts (id, gym_id, author_id, staff_id, body, created_at) values ('gp1', 'sst', '${author.id}', null, 'rude notice', ${NOW - 1000})`);
  }
  const bodies = async (viewer: P) =>
    ((await json<{ news: { kind: string; body?: string }[] }>(await call('GET', '/api/gyms/sst/page', undefined, viewer.cookie))).news)
      .flatMap((n) => (n.kind === 'post' ? [n.body] : []));

  it('a report is accepted, the reporter stops seeing it, others still do', async () => {
    const troll = await player('Troll');
    const a = await player('Ada');
    const other = await player('Other');
    posted(troll);
    expect(await bodies(a)).toEqual(['rude notice']);
    expect((await report(a, 'gym_post', 'gp1', { reason: 'spam' })).status).toBe(200);
    expect(await bodies(a)).toEqual([]);
    expect(await bodies(other)).toEqual(['rude notice']);
  });

  it('a staff post is never held automatically: three reporters send it to the owner, and others still see it', async () => {
    const troll = await player('Troll');
    const other = await player('Other');
    const own = await owner(await player('Boss'));
    posted(troll);
    await threeReports('gym_post', 'gp1');
    expect(held('gym_post', 'gp1').n).toBe(0);
    expect(await bodies(other)).toEqual(['rude notice']);
    expect((await adminList(own)).items[0]).toMatchObject({ targetType: 'gym_post', targetId: 'gp1', held: false });
  });

  it('reporting your own post is 400 self; a deleted post is 404 target_not_found', async () => {
    const troll = await player('Troll');
    const a = await player('Ada');
    posted(troll);
    const own = await report(troll, 'gym_post', 'gp1');
    expect(own.status).toBe(400);
    expect(await own.json()).toEqual({ error: 'self' });
    f.db.exec("update gym_posts set deleted_at = 1, body = '' where id = 'gp1'");
    const gone = await report(a, 'gym_post', 'gp1');
    expect(gone.status).toBe(404);
    expect(await gone.json()).toEqual({ error: 'target_not_found' });
  });

  it('a climb reason on a gym post is refused', async () => {
    const troll = await player('Troll');
    const a = await player('Ada');
    posted(troll);
    expect((await report(a, 'gym_post', 'gp1', { reason: 'loose_hold' })).status).toBe(400);
  });

  it('the owner sees the body; Remove wipes it and sets deleted_at', async () => {
    const troll = await player('Troll');
    const other = await player('Other');
    const own = await owner(await player('Boss'));
    posted(troll);
    await threeReports('gym_post', 'gp1');
    expect((await adminList(own)).items[0]).toMatchObject({ targetType: 'gym_post', targetId: 'gp1', label: 'rude notice', held: false });
    expect((await resolve(own, 'gym_post', 'gp1', 'remove')).status).toBe(200);
    expect(f.db.prepare("select body, deleted_at is not null as gone from gym_posts where id = 'gp1'").get()).toEqual({ body: '', gone: 1 });
    expect(await bodies(other)).toEqual([]);
  });

  it('suspend7 suspends the author, who then cannot post (suspended)', async () => {
    const own = await owner(await player('Boss'));
    const troll = await player('Troll');
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('st1', 'sst', '${troll.email}', 'Troll', 'setter', 0)`);
    f.db.exec(`insert into gym_posts (id, gym_id, author_id, staff_id, body, created_at) values ('gp1', 'sst', '${troll.id}', 'st1', 'rude notice', ${NOW - 1000})`);
    await threeReports('gym_post', 'gp1');
    expect((await resolve(own, 'gym_post', 'gp1', 'suspend7')).status).toBe(200);
    const row = f.db.prepare('select suspended_until from players where id = ?').get(troll.id) as { suspended_until: number | null };
    expect(row.suspended_until).toBeGreaterThan(NOW);
    const blocked = await call('POST', '/api/gyms/sst/posts', { body: 'again' }, troll.cookie);
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toEqual({ error: 'suspended' });
  });
});

describe('reporting a list', () => {
  const listOf = (owner: P, id = 'L1', o: { pub?: number; name?: string; deleted?: boolean } = {}) =>
    f.db.exec(
      `insert into lists (id, owner_id, name, is_public, created_at, updated_at, deleted_at) values ('${id}', '${owner.id}', '${o.name ?? 'Rude list'}', ${o.pub ?? 1}, ${NOW - 1000}, ${NOW - 1000}, ${o.deleted ? NOW - 500 : 'null'})`,
    );
  const read = async (viewer: P, id = 'L1') => (await call('GET', `/api/lists/${id}`, undefined, viewer.cookie)).status;

  it('a report is accepted, the reporter gets the 404 at once, a repeat is 200 ok', async () => {
    const b = await player('Bea');
    const a = await player('Ada');
    const other = await player('Other');
    listOf(b);
    expect(await read(a)).toBe(200);
    expect((await report(a, 'list', 'L1')).status).toBe(200);
    expect(await read(a)).toBe(404);
    expect(await read(other)).toBe(200);
    const again = await report(a, 'list', 'L1');
    expect(again.status).toBe(200);
    expect(await json(again)).toEqual({ ok: true });
    expect(f.db.prepare("select count(*) n from reports where target_type = 'list'").get()).toEqual({ n: 1 });
  });

  it('three reporters hold it: a 404 for a stranger, 200 for its owner', async () => {
    const b = await player('Bea');
    const stranger = await player('Stranger');
    listOf(b);
    await threeReports('list', 'L1');
    expect(held('list', 'L1').n).toBe(1);
    expect(await read(stranger)).toBe(404);
    expect(await read(b)).toBe(200);
  });

  it('private, blocked, deleted and unknown lists are all the same 404 target_not_found', async () => {
    const b = await player('Bea');
    const a = await player('Ada');
    const c = await player('Cy');
    listOf(b, 'priv', { pub: 0 });
    listOf(b, 'gone', { deleted: true });
    listOf(c, 'blk');
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${c.id}', '${a.id}', ${NOW})`);
    const seen: { status: number; body: string }[] = [];
    for (const id of ['priv', 'gone', 'blk', crypto.randomUUID()]) {
      const res = await report(a, 'list', id);
      seen.push({ status: res.status, body: await res.text() });
    }
    for (const s of seen) expect(s).toEqual({ status: 404, body: JSON.stringify({ error: 'target_not_found' }) });
    expect(f.db.prepare("select count(*) n from reports where target_type = 'list'").get()).toEqual({ n: 0 });
  });

  it('reporting your own list is 400 self', async () => {
    const b = await player('Bea');
    listOf(b);
    const res = await report(b, 'list', 'L1');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'self' });
  });

  it('a climb reason on a list is refused', async () => {
    const b = await player('Bea');
    const a = await player('Ada');
    listOf(b);
    expect((await report(a, 'list', 'L1', { reason: 'loose_hold' })).status).toBe(400);
  });

  it('the owner sees the name; Remove renames it Untitled list and makes it private', async () => {
    const b = await player('Bea');
    const a = await player('Ada');
    const own = await owner(await player('Boss'));
    listOf(b);
    await threeReports('list', 'L1');
    expect((await adminList(own)).items[0]).toMatchObject({ targetType: 'list', targetId: 'L1', label: 'Rude list', held: true });
    expect((await resolve(own, 'list', 'L1', 'remove')).status).toBe(200);
    expect(f.db.prepare("select name, is_public from lists where id = 'L1'").get()).toEqual({ name: 'Untitled list', is_public: 0 });
    expect(await read(a)).toBe(404);
    expect(await read(b)).toBe(200);
  });

  it('Keep lifts the hold', async () => {
    const b = await player('Bea');
    const other = await player('Other');
    const own = await owner(await player('Boss'));
    listOf(b);
    await threeReports('list', 'L1');
    expect((await resolve(own, 'list', 'L1', 'keep')).status).toBe(200);
    expect(await read(other)).toBe(200);
  });

  it('suspend7 suspends the owner, also after the list was deleted, and hides their other public lists', async () => {
    const b = await player('Bea');
    const a = await player('Ada');
    const own = await owner(await player('Boss'));
    listOf(b);
    listOf(b, 'L2', { name: 'Fine list' });
    await threeReports('list', 'L1');
    f.db.exec("update lists set deleted_at = " + NOW + ", name = '', is_public = 0 where id = 'L1'");
    expect((await resolve(own, 'list', 'L1', 'suspend7')).status).toBe(200);
    const row = f.db.prepare('select suspended_until from players where id = ?').get(b.id) as { suspended_until: number | null };
    expect(row.suspended_until).toBeGreaterThan(NOW);
    expect(await read(a, 'L2')).toBe(404);
  });

  it('missing_climb: the generic door refuses it, its rows do not count toward the daily limit, and remove is 400', async () => {
    const a = await player('Ada');
    const boss = await owner(await player('Boss'));
    for (const reason of ['missing_climb', 'other']) {
      const res = await report(a, 'missing_climb', 'w1', { reason });
      expect(res.status).toBe(400);
    }
    for (let i = 0; i < 20; i++) f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('mc${i}', '${a.id}', 'missing_climb', 'wx${i}', 'missing_climb', ${NOW - 1000})`);
    const t = await player('Troll');
    expect((await report(a, 'player', t.id, { reason: 'spam' })).status).toBe(200);
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('mcw', '${a.id}', 'missing_climb', 'w1', 'missing_climb', ${NOW - 1000})`);
    const res = await resolve(boss, 'missing_climb', 'w1', 'remove');
    expect(res.status).toBe(400);
    expect(await json(res)).toEqual({ error: 'invalid', field: 'action' });
  });

  it('the generic climb replace count ignores missing_climb rows', async () => {
    const a = await player('Ada');
    expect((await report(a, 'climb', 'c1', { reason: 'loose_hold' })).status).toBe(200);
    for (let i = 0; i < 20; i++) f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('mx${i}', '${a.id}', 'missing_climb', 'wx${i}', 'missing_climb', ${NOW})`);
    f.db.exec(`update reports set created_at = ${NOW - 2 * DAY} where target_type = 'climb'`);
    expect((await report(a, 'climb', 'c1', { reason: 'safety', note: 'new' })).status).toBe(200);
    expect(f.db.prepare("select reason, note from reports where target_type = 'climb'").get()).toEqual({ reason: 'safety', note: 'new' });
    expect(f.db.prepare("select count(*) n from reports where target_type = 'missing_climb' and created_at = ?").get(NOW)).toEqual({ n: 20 });
  });
});

describe('reporting a spray problem (S3)', () => {
  /** A published wall with a current photo and two holds, a published problem pr (with a description) and a draft dr, both by `setter`. */
  function seeded(setter: P) {
    f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
    f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
    f.db.exec(`insert into spray_holds (id, photo_id, wall_id, points, created_at, updated_at) values
      ('sh1', 'sp1', 'sw1', '[[0.1,0.1],[0.2,0.1],[0.2,0.2]]', 1, 1), ('sh2', 'sp1', 'sw1', '[[0.5,0.5],[0.6,0.5],[0.6,0.6]]', 1, 1)`);
    for (const [id, status, desc] of [['pr', 'published', "'Sharp crimps, watch the heel'"], ['dr', 'draft', 'null']] as const) {
      f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, description, foot_rule, status, created_at, updated_at, published_at)
        values ('${id}', 'sw1', 'sst', 'sp1', '${setter.id}', 'Test line', ${desc}, 'marked', '${status}', 1, 1, ${status === 'published' ? 1 : 'null'})`);
      f.db.exec(`insert into spray_problem_holds (problem_id, hold_id, role) values ('${id}', 'sh1', 'start'), ('${id}', 'sh2', 'finish')`);
    }
  }
  const view = async (p: P, id: string) => (await call('GET', `/api/spray/problems/${id}`, undefined, p.cookie)).status;

  it('a report is accepted, the reporter stops seeing it, the setter cannot report their own', async () => {
    const setter = await player('Sam');
    const q = await player('Quin');
    const other = await player('Other');
    seeded(setter);
    const res = await report(q, 'spray_problem', 'pr', { reason: 'spam' });
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ ok: true });
    expect(await view(q, 'pr')).toBe(404);
    expect(await view(other, 'pr')).toBe(200);
    expect(await json(await call('GET', '/api/reports/mine', undefined, q.cookie))).toEqual({ items: [{ targetType: 'spray_problem', targetId: 'pr' }] });
    const own = await report(setter, 'spray_problem', 'pr');
    expect(own.status).toBe(400);
    expect(await json(own)).toEqual({ error: 'self' });
  });

  it('three reporters hold it: gone for a stranger, still there for its setter', async () => {
    const setter = await player('Sam');
    const other = await player('Other');
    seeded(setter);
    await threeReports('spray_problem', 'pr');
    expect(held('spray_problem', 'pr').n).toBe(1);
    expect(await view(other, 'pr')).toBe(404);
    expect(await view(setter, 'pr')).toBe(200);
  });

  it('a draft that the reporter cannot see is not found', async () => {
    const setter = await player('Sam');
    const q = await player('Quin');
    seeded(setter);
    const res = await report(q, 'spray_problem', 'dr');
    expect(res.status).toBe(404);
    expect(await json(res)).toEqual({ error: 'target_not_found' });
    expect((await report(q, 'spray_problem', 'nope')).status).toBe(404);
  });

  it('the owner sees name and description, and remove wipes both and hides it from everyone', async () => {
    const setter = await player('Sam');
    const q = await player('Quin');
    const boss = await owner(await player('Boss'));
    seeded(setter);
    await threeReports('spray_problem', 'pr');
    expect((await adminList(boss)).items[0]).toMatchObject({ targetType: 'spray_problem', targetId: 'pr', label: 'Test line · Sharp crimps, watch the heel', held: true });
    expect((await resolve(boss, 'spray_problem', 'pr', 'remove')).status).toBe(200);
    const row = f.db.prepare("select name, description, deleted_at is not null as gone from spray_problems where id = 'pr'").get();
    expect(row).toEqual({ name: 'Removed problem', description: null, gone: 1 });
    expect(await view(q, 'pr')).toBe(404);
    expect(await view(setter, 'pr')).toBe(404);
  });

  it('a reporter who cannot see the problem finds nothing: blocked, hidden, retired wall, discarded photo', async () => {
    const setter = await player('Sam');
    const q = await player('Quin');
    seeded(setter);
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${q.id}', '${setter.id}', 1)`);
    expect(await json(await report(q, 'spray_problem', 'pr'))).toEqual({ error: 'target_not_found' });
    f.db.exec('delete from blocks');
    f.db.exec("update spray_problems set hidden_at = 1 where id = 'pr'");
    expect((await report(q, 'spray_problem', 'pr')).status).toBe(404);
    f.db.exec("update spray_problems set hidden_at = null where id = 'pr'");
    f.db.exec("update spray_walls set status = 'retired' where id = 'sw1'");
    expect((await report(q, 'spray_problem', 'pr')).status).toBe(404);
    f.db.exec("update spray_walls set status = 'published' where id = 'sw1'");
    f.db.exec('update spray_wall_photos set discarded_at = 1');
    expect((await report(q, 'spray_problem', 'pr')).status).toBe(404);
    f.db.exec('update spray_wall_photos set discarded_at = null');
    expect((await report(q, 'spray_problem', 'pr')).status).toBe(200);
  });

  it('a custom foot rule shows in the owner label and is wiped on remove', async () => {
    const setter = await player('Sam');
    const boss = await owner(await player('Boss'));
    seeded(setter);
    f.db.exec("update spray_problems set foot_rule = 'custom', foot_rule_text = 'Smears only' where id = 'pr'");
    await threeReports('spray_problem', 'pr');
    expect((await adminList(boss)).items[0]!.label).toBe('Test line · Sharp crimps, watch the heel · Smears only');
    expect((await resolve(boss, 'spray_problem', 'pr', 'remove')).status).toBe(200);
    expect(f.db.prepare("select foot_rule, foot_rule_text from spray_problems where id = 'pr'").get()).toEqual({ foot_rule: 'marked', foot_rule_text: null });
  });

  it('suspend7 suspends the setter', async () => {
    const setter = await player('Sam');
    const boss = await owner(await player('Boss'));
    seeded(setter);
    await threeReports('spray_problem', 'pr');
    expect((await resolve(boss, 'spray_problem', 'pr', 'suspend7')).status).toBe(200);
    const row = f.db.prepare('select suspended_until from players where id = ?').get(setter.id) as { suspended_until: number | null };
    expect(row.suspended_until).toBeGreaterThan(NOW);
  });
});

describe('reporting a spray comment (S5)', () => {
  /** A published wall and problem by `setter`, with a comment `kc` by `author`. */
  function seeded(setter: P, author: P) {
    f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
    f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
    f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, foot_rule, status, created_at, updated_at, published_at)
      values ('pr', 'sw1', 'sst', 'sp1', '${setter.id}', 'Test line', 'marked', 'published', 1, 1, 1)`);
    f.db.exec(`insert into spray_comments (id, problem_id, author_id, body, created_at) values ('kc', 'pr', '${author.id}', 'rude words', ${NOW - 1000})`);
  }
  const list = async (p: P) => (await json<{ items: { id: string }[] }>(await call('GET', '/api/spray/problems/pr/comments', undefined, p.cookie))).items.map((i) => i.id);

  it('a report is accepted, the reporter stops seeing it, the author cannot report their own', async () => {
    const setter = await player('Sam');
    const author = await player('Quin');
    const a = await player('Ann');
    const b = await player('Bea');
    seeded(setter, author);
    expect((await report(a, 'spray_comment', 'kc', { reason: 'spam' })).status).toBe(200);
    expect(await list(a)).toEqual([]);
    expect(await list(b)).toEqual(['kc']);
    expect(await json(await call('GET', '/api/reports/mine', undefined, a.cookie))).toEqual({ items: [{ targetType: 'spray_comment', targetId: 'kc' }] });
    const own = await report(author, 'spray_comment', 'kc');
    expect(own.status).toBe(400);
    expect(await json(own)).toEqual({ error: 'self' });
    expect((await report(a, 'spray_comment', 'nope')).status).toBe(404);
  });

  it('three reporters hold it: gone for a stranger, still there for its author', async () => {
    const setter = await player('Sam');
    const author = await player('Quin');
    const other = await player('Other');
    seeded(setter, author);
    await threeReports('spray_comment', 'kc');
    expect(held('spray_comment', 'kc').n).toBe(1);
    expect(await list(other)).toEqual([]);
    expect(await list(author)).toEqual(['kc']);
  });

  it('the owner sees the body, and remove wipes it and takes the comment out of every list', async () => {
    const setter = await player('Sam');
    const author = await player('Quin');
    const boss = await owner(await player('Boss'));
    seeded(setter, author);
    await threeReports('spray_comment', 'kc');
    expect((await adminList(boss)).items[0]).toMatchObject({ targetType: 'spray_comment', targetId: 'kc', label: 'rude words', held: true });
    expect((await resolve(boss, 'spray_comment', 'kc', 'remove')).status).toBe(200);
    expect(f.db.prepare("select body, deleted_at is not null as gone from spray_comments where id = 'kc'").get()).toEqual({ body: '', gone: 1 });
    expect(await list(author)).toEqual([]);
  });

  it('a comment on a problem the reporter cannot open is not found', async () => {
    const setter = await player('Sam');
    const author = await player('Quin');
    const q = await player('Reed');
    seeded(setter, author);
    f.db.exec("update spray_problems set hidden_at = 1 where id = 'pr'");
    expect(await json(await report(q, 'spray_comment', 'kc'))).toEqual({ error: 'target_not_found' });
  });
});

describe("the owner's review page under a flood", () => {
  it('shows the newest 100 items and counts the rest as more', async () => {
    const boss = await owner(await player('Boss'));
    const ada = await player('Ada');
    const insert = f.db.prepare(`insert into reports (id, reporter_id, target_type, target_id, reason, note, created_at) values (?, ?, 'player', ?, 'harassment', null, ?)`);
    for (let i = 0; i < 105; i++) insert.run(`r${i}`, ada.id, `gone${i}`, NOW - 1000 + i);
    const res = await call('GET', '/api/admin/reports', undefined, boss.cookie);
    expect(res.status).toBe(200);
    const list = AdminReportsSchema.parse(await res.json());
    expect(list.items).toHaveLength(100);
    expect(list.items[0]!.targetId).toBe('gone104');
    expect(list.more).toBe(5);
  });

  it('says nothing about more when everything fits', async () => {
    const boss = await owner(await player('Boss'));
    const list = AdminReportsSchema.parse(await json(await call('GET', '/api/admin/reports', undefined, boss.cookie)));
    expect(list.more).toBeUndefined();
  });
});
