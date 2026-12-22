// Track B: who is told about each event. Never the actor, only active staff of that gym, and only when the event landed
// (the notice is in the event's batch, guarded by its effect).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';
import { toB64url } from '../src/push/webpush';

const DATE = '2026-11-18';
const API = '/api/setter';

type Who = { cookie: string; staffId: string };
let f: SetterFixture;
let boss: Who;
let ana: Who;
let ben: Who;
let green: string;
let setId: string;
let slots: string[];

const staffAs = async (name: string, gym = 'sst'): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, gym, s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};
const notices = (w: Who) => f.db.prepare('select kind, text, link from setter_notices where staff_id = ? order by created_at').all(w.staffId) as { kind: string; text: string; link: string }[];
const all = () => (f.db.prepare('select count(*) as n from setter_notices').get() as { n: number }).n;
const claim = (n: number, w: Who, body: unknown = {}) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/claim`, body, w.cookie);
const take = (id: string, stretch: number, pos: number, w: Who) => f.call('POST', `${API}/climbs/${id}/take`, { stretch, pos, tag: null }, w.cookie);
const day = async (w: Who) => (await f.call('GET', `${API}/gyms/sst/day/${DATE}`, undefined, w.cookie)).json();

beforeEach(async () => {
  f = setterFixture();
  const o = await owner(f);
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, o.cookie);
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name: 'Green', hex: '#22aa44' }, o.cookie)).json();
  green = list.find((c: { name: string }) => c.name === 'Green').id;
  const d = await (
    await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: await dayRev(f, 'sst', DATE, o.cookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 2, '5': 3 } }] }] }, o.cookie)
  ).json();
  setId = d.walls[0].set.id;
  slots = d.walls[0].set.climbs.map((c: { id: string }) => c.id); // V3, V3, V5, V5, V5
  boss = { cookie: o.cookie, staffId: d.me };
  ana = await staffAs('ana');
  ben = await staffAs('ben');
});

afterEach(() => vi.unstubAllGlobals());

describe('warnings that name you', () => {
  it('tells the other setter, in the words their board uses, and never the one who took', async () => {
    await claim(0, ben);
    await claim(1, ana);
    expect((await take(slots[0]!, 0, 3, ben)).status).toBe(200);
    expect(all()).toBe(0); // nobody else is named yet
    expect((await take(slots[1]!, 1, 0, ana)).status).toBe(200); // a second green V3 right beside ben's
    expect(notices(ana)).toEqual([]);
    const got = notices(ben);
    expect(got.length).toBeGreaterThan(0);
    expect(got[0]!.kind).toBe('warning');
    expect(got[0]!.link).toBe(`/setter/sst/day/${DATE}#wall-w1`);
    // the same text ben's own board shows him
    const board = (await day(ben)).warnings.map((w: { text: string }) => w.text);
    for (const n of got) expect(board).toContain(n.text);
    expect(got[0]!.text).toMatch(/^Your green V3 is next to ana['’]s green V3/);
  });

  it('writes nothing when the take is refused', async () => {
    await claim(0, ben);
    await claim(1, ana);
    await take(slots[0]!, 0, 3, ben);
    await take(slots[2]!, 1, 0, ana); // fills ana's place 0
    const before = all();
    expect((await take(slots[1]!, 1, 0, ana)).status).toBe(409); // place_full: the green V3 would have sat beside ben's
    expect(all()).toBe(before);
  });

  it('a move that lands a climb beside someone tells them', async () => {
    await claim(0, ben);
    await claim(1, ana);
    await take(slots[0]!, 0, 3, ben);
    await take(slots[1]!, 1, 2, ana); // not beside
    const before = notices(ben).length;
    expect((await f.call('POST', `${API}/climbs/${slots[1]}/move`, { pos: 0 }, ana.cookie)).status).toBe(200);
    expect(notices(ben).length).toBeGreaterThan(before);
    expect(notices(ana)).toEqual([]);
  });
});

describe('stretches and slots', () => {
  it('a head setter giving a stretch tells the setter; claiming your own tells nobody', async () => {
    await claim(0, ana);
    expect(all()).toBe(0);
    expect((await claim(1, boss, { staffId: ben.staffId })).status).toBe(200);
    expect(notices(ben)).toEqual([{ kind: 'assigned', text: expect.stringMatching(/gave you stretch 2 on .+ \(Wed 18 Nov\)/), link: `/setter/sst/day/${DATE}#wall-w1` }]);
    expect((await claim(1, boss, { staffId: ben.staffId })).status).toBe(200); // already his: no second notice
    expect(notices(ben)).toHaveLength(1);
  });

  it('a head setter releasing your stretch or slot tells you; releasing your own tells nobody', async () => {
    await claim(0, ben);
    await take(slots[0]!, 0, 0, ben);
    await claim(1, ana);
    await take(slots[2]!, 1, 0, ana);
    expect((await f.call('POST', `${API}/climbs/${slots[2]}/release`, {}, ana.cookie)).status).toBe(200);
    expect(notices(ana)).toEqual([]);
    expect((await f.call('POST', `${API}/climbs/${slots[0]}/release`, {}, boss.cookie)).status).toBe(200);
    expect(notices(ben).map((n) => n.kind)).toEqual(['released']);
    expect(notices(ben)[0]!.text).toMatch(/put your green V3 on .+ back in the pool/);
    expect((await f.call('POST', `${API}/sets/${setId}/stretches/0/release`, {}, boss.cookie)).status).toBe(200);
    expect(notices(ben).map((n) => n.kind)).toEqual(['released', 'released']);
    expect(notices(ben)[1]!.text).toMatch(/released your stretch 1/);
  });

  it('a head setter editing or tagging your climb tells you what changed; your own edits tell nobody', async () => {
    await claim(0, ana);
    expect((await take(slots[0]!, 0, 0, ana)).status).toBe(200);
    const read = async () => (await f.call('GET', `${API}/climbs/${slots[0]}`, undefined, boss.cookie)).json();
    const edit = (c: Record<string, unknown>, patch: Record<string, unknown>) => ({
      version: c.version, colorId: c.colorId, grade: c.grade, status: c.status, setterIds: c.setterIds, tags: c.tags, risk: c.risk,
      intensity: c.intensity, complexity: c.complexity, notes: c.notes, name: c.name, gem: c.gem, benchmark: c.benchmark,
      points: c.points, pin: c.pin, dateSet: c.dateSet, ...patch,
    });
    let c = await read();
    expect((await f.call('PUT', `${API}/climbs/${slots[0]}`, edit(c, { status: 5, notes: 'Top is loose' }), boss.cookie)).status).toBe(200);
    expect(notices(ana)).toEqual([{ kind: 'edited', text: expect.stringMatching(/edited your green V3 on .+ \(Wed 18 Nov\): status, notes$/), link: `/setter/sst/day/${DATE}#wall-w1` }]);
    c = await read();
    expect((await f.call('PUT', `${API}/climbs/${slots[0]}`, edit(c, {}), boss.cookie)).status).toBe(200); // nothing changed
    expect((await f.call('POST', `${API}/climbs/tag`, { ids: [slots[0]], add: ['holds-jug'], remove: [] }, boss.cookie)).status).toBe(200);
    expect(notices(ana).map((n) => n.text.split(': ')[1])).toEqual(['status, notes', 'styles']);
    c = await read();
    expect((await f.call('PUT', `${API}/climbs/${slots[0]}`, edit(c, { notes: 'Fixed' }), ana.cookie)).status).toBe(200);
    expect(notices(ana)).toHaveLength(2);
    expect(notices(boss)).toEqual([]);
  });

  it('a setter removed from the team gets nothing', async () => {
    f.db.prepare('update setter_staff set removed_at = 1 where id = ?').run(ben.staffId);
    expect((await claim(1, boss, { staffId: ben.staffId })).status).toBe(400); // can't assign to them either
    f.db.prepare('update setter_staff set removed_at = null where id = ?').run(ben.staffId);
    await claim(1, boss, { staffId: ben.staffId });
    await take(slots[0]!, 1, 0, ben);
    f.db.prepare('update setter_staff set removed_at = 1 where id = ?').run(ben.staffId);
    f.db.prepare('delete from setter_notices').run();
    await f.call('POST', `${API}/climbs/${slots[0]}/release`, {}, boss.cookie);
    expect(all()).toBe(0);
  });

  it('staff of another gym are never told', async () => {
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) select 'g2', 'g2', 'Other', timezone, lat, lng, open_hours_json, config_json from gyms where id = 'sst'`);
    const stranger = await staffAs('stranger', 'g2');
    f.db.exec(`insert into setter_notices (id, gym_id, staff_id, kind, text, link, created_at) values ('x', 'sst', '${stranger.staffId}', 'task', 't', '/', 0)`);
    // the guard requires an active row in this gym: a draft for them lands nowhere
    const { noticeInserts } = await import('../src/setter/notify');
    const { statements } = noticeInserts(f.env.DB, 'sst', boss.staffId, [{ staffId: stranger.staffId, kind: 'task', text: 'x2', link: '/' }], null, 1);
    await f.env.DB.batch(statements);
    expect((f.db.prepare('select count(*) as n from setter_notices where staff_id = ?').get(stranger.staffId) as { n: number }).n).toBe(1);
  });
});

describe('tasks, plans and publishing', () => {
  it('a task given to someone tells them once', async () => {
    const res = await f.call('POST', `${API}/gyms/sst/tasks`, { kind: 'wash', title: 'Wash the jugs', assignee: ana.staffId }, boss.cookie);
    expect(res.status).toBe(200);
    const id = (await res.json()).id;
    expect(notices(ana)).toEqual([{ kind: 'task', text: expect.stringMatching(/gave you a task: Wash the jugs/), link: '/setter/sst/tasks' }]);
    await f.call('PUT', `${API}/tasks/${id}`, { kind: 'wash', title: 'Wash the big jugs', assignee: ana.staffId }, boss.cookie);
    expect(notices(ana)).toHaveLength(1);
    await f.call('PUT', `${API}/tasks/${id}`, { kind: 'wash', title: 'Wash the big jugs', assignee: ben.staffId }, boss.cookie);
    expect(notices(ben).map((n) => n.kind)).toEqual(['task']);
    await f.call('POST', `${API}/gyms/sst/tasks`, { kind: 'wash', title: 'Mine', assignee: ana.staffId }, ana.cookie);
    expect(notices(ana)).toHaveLength(1); // your own task: nothing
  });

  it('a changed plan and a dropped wall tell whoever holds a stretch there', async () => {
    await claim(0, ana);
    const put = async (counts: Record<string, number>) =>
      f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: await dayRev(f, 'sst', DATE, boss.cookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts }] }] }, boss.cookie);
    expect((await put({ '3': 2, '5': 3 })).status).toBe(200); // same plan: nothing changed
    expect(notices(ana)).toEqual([]);
    expect((await put({ '3': 2, '5': 4 })).status).toBe(200);
    expect(notices(ana).map((n) => [n.kind, n.text])).toEqual([['plan', expect.stringMatching(/changed the plan for .+ \(Wed 18 Nov\)/)]]);
    expect((await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: await dayRev(f, 'sst', DATE, boss.cookie), walls: [] }, boss.cookie)).status).toBe(200);
    expect(notices(ana).map((n) => n.text)[1]).toMatch(/dropped .+ from Wed 18 Nov/);
  });

  it('publishing tells the holders the wall is live; a refused publish tells the holders in the way', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await claim(1, ben);
    await take(slots[2]!, 1, 0, ben);
    f.db.prepare('update setter_climbs set status = 5 where id = ?').run(slots[2]!);
    expect((await f.call('POST', `${API}/sets/${setId}/publish`, { finishedOnly: true }, ben.cookie)).status).toBe(403);
    expect(notices(ana).map((n) => n.kind)).toEqual(['refused']);
    expect(notices(ben)).toEqual([]);
    expect((await f.call('POST', `${API}/sets/${setId}/publish`, {}, boss.cookie)).status).toBe(200);
    expect(notices(ana).map((n) => n.kind)).toEqual(['refused', 'live']);
    expect(notices(ben).map((n) => n.kind)).toEqual(['live']);
  });
});

describe('the inbox and push', () => {
  it('lists newest first, counts unread, marks read', async () => {
    await claim(1, boss, { staffId: ben.staffId });
    await f.call('POST', `${API}/gyms/sst/tasks`, { kind: 'wash', title: 'Jugs', assignee: ben.staffId }, boss.cookie);
    const list = await (await f.call('GET', `${API}/gyms/sst/notices`, undefined, ben.cookie)).json();
    expect(list.unread).toBe(2);
    expect(list.notices.map((n: { kind: string }) => n.kind)).toEqual(['task', 'assigned']);
    expect((await day(ben)).unread).toBe(2);
    expect((await (await f.call('GET', `${API}/gyms/sst/due`, undefined, ben.cookie)).json()).unread).toBe(2);
    expect(await (await f.call('POST', `${API}/gyms/sst/notices/read`, { ids: [list.notices[0].id] }, ben.cookie)).json()).toEqual({ unread: 1 });
    expect(await (await f.call('POST', `${API}/gyms/sst/notices/read`, {}, ben.cookie)).json()).toEqual({ unread: 0 });
    expect((await day(ana)).unread).toBe(0);
  });

  it('a new notice moves the day rev (no 204), and a plan saved with that rev is not stale', async () => {
    const before = await day(ben);
    expect((await f.call('GET', `${API}/gyms/sst/day/${DATE}?rev=${encodeURIComponent(before.rev)}`, undefined, ben.cookie)).status).toBe(204);
    await f.call('POST', `${API}/gyms/sst/tasks`, { kind: 'wash', title: 'Jugs', assignee: ben.staffId }, boss.cookie);
    const res = await f.call('GET', `${API}/gyms/sst/day/${DATE}?rev=${encodeURIComponent(before.rev)}`, undefined, ben.cookie);
    expect(res.status).toBe(200);
    const after = await res.json();
    expect(after.unread).toBe(before.unread + 1);
    const boss1 = await day(boss);
    const walls = [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 2, '5': 3 } }] }];
    expect((await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: boss1.rev, walls }, boss.cookie)).status).toBe(200);
  });

  it('a push that fails never fails the request, and a kind switched off is not sent', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('push service down');
    });
    vi.stubGlobal('fetch', fetchMock);
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    f.env.VAPID_PUBLIC_KEY = toB64url(new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer));
    f.env.VAPID_PRIVATE_KEY = ((await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey).d!;
    f.env.VAPID_SUBJECT = 'mailto:push@vekt.invalid';
    const p256dh = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
    const sub = await f.call('POST', `${API}/push/subscribe`, { endpoint: 'https://push.example.com/ben', keys: { p256dh, auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }, ben.cookie);
    expect(sub.status).toBe(200);
    expect((await sub.json()).devices).toBe(1);
    expect((await claim(1, boss, { staffId: ben.staffId })).status).toBe(200);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(notices(ben)).toHaveLength(1);

    expect((await (await f.call('PUT', `${API}/push/settings`, { off: ['task'] }, ben.cookie)).json()).off).toEqual(['task']);
    await f.call('POST', `${API}/gyms/sst/tasks`, { kind: 'wash', title: 'Jugs', assignee: ben.staffId }, boss.cookie);
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(notices(ben)).toHaveLength(2); // the inbox still gets it
  });

  it('push routes are for setters only', async () => {
    const climber = await f.signIn('climber');
    expect((await f.call('GET', `${API}/push/settings`, undefined, climber.cookie)).status).toBe(403);
    expect((await f.call('GET', `${API}/push/settings`)).status).toBe(401);
    expect((await f.call('POST', `${API}/push/native`, { token: 'ab'.repeat(32) }, climber.cookie)).status).toBe(403);
    expect((await f.call('POST', `${API}/push/unsubscribe`, { token: 'ab'.repeat(32) }, climber.cookie)).status).toBe(403);
  });

  it('turning push off with allNative drops every phone of this account, and nothing else', async () => {
    const subs = () => f.db.prepare('select endpoint, apns_token from setter_push_subs order by endpoint, apns_token').all();
    const p256dh = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
    await f.call('POST', `${API}/push/native`, { token: 'aa'.repeat(32) }, ana.cookie);
    await f.call('POST', `${API}/push/native`, { token: 'bb'.repeat(32) }, ana.cookie);
    await f.call('POST', `${API}/push/subscribe`, { endpoint: 'https://push.example.com/ana', keys: { p256dh, auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }, ana.cookie);
    await f.call('POST', `${API}/push/native`, { token: 'cc'.repeat(32) }, ben.cookie);
    // an empty body still drops nothing
    expect((await (await f.call('POST', `${API}/push/unsubscribe`, {}, ana.cookie)).json()).devices).toBe(3);
    const off = await f.call('POST', `${API}/push/unsubscribe`, { allNative: true }, ana.cookie);
    expect(off.status).toBe(200);
    expect((await off.json()).devices).toBe(1);
    expect(subs()).toEqual([
      { endpoint: null, apns_token: 'cc'.repeat(32) },
      { endpoint: 'https://push.example.com/ana', apns_token: null },
    ]);
  });

  it('the iPhone app’s token is saved for the setter signed in, and moves when another setter signs in on that phone', async () => {
    const subs = () => f.db.prepare('select user_id, endpoint, apns_token from setter_push_subs order by user_id').all();
    const token = 'AB'.repeat(32);
    const native = await f.call('POST', `${API}/push/native`, { token }, ana.cookie);
    expect(native.status).toBe(200);
    expect((await native.json()).devices).toBe(1);
    expect((await f.call('POST', `${API}/push/native`, { token: 'xyz' }, ana.cookie)).status).toBe(400);
    const benId = (f.db.prepare("select id from user where name = 'ben'").get() as { id: string }).id;
    expect((await (await f.call('POST', `${API}/push/native`, { token }, ben.cookie)).json()).devices).toBe(1);
    expect(subs()).toEqual([{ user_id: benId, endpoint: null, apns_token: token.toLowerCase() }]);
    expect((await (await f.call('GET', `${API}/push/settings`, undefined, ana.cookie)).json()).devices).toBe(0);
  });

  it('unsubscribe drops a token or a browser of your own, and never another setter’s', async () => {
    const p256dh = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
    const endpoint = 'https://push.example.com/ana';
    await f.call('POST', `${API}/push/subscribe`, { endpoint, keys: { p256dh, auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }, ana.cookie);
    await f.call('POST', `${API}/push/native`, { token: 'cd'.repeat(32) }, ana.cookie);
    expect((await (await f.call('POST', `${API}/push/unsubscribe`, { endpoint, token: 'cd'.repeat(32) }, ben.cookie)).json()).devices).toBe(0);
    expect((await (await f.call('GET', `${API}/push/settings`, undefined, ana.cookie)).json()).devices).toBe(2);
    expect((await (await f.call('POST', `${API}/push/unsubscribe`, { token: 'CD'.repeat(32) }, ana.cookie)).json()).devices).toBe(1);
    expect((await (await f.call('POST', `${API}/push/unsubscribe`, { endpoint }, ana.cookie)).json()).devices).toBe(0);
  });
});

describe('rope walls name anchors', () => {
  it('stretch names', async () => {
    const { stretchName } = await import('../src/setter/notify');
    const rope = { id: 'w', kind: 'rope' as const, layout: { start: 1, end: 6, places: [1, 2, 1, 2, 1, 2] }, stretchSize: 2, anchorStart: 1, anchorEnd: 6, places: null };
    expect(stretchName(null, 1)).toBe('stretch 2');
    expect(stretchName(rope, 0)).toBe('anchors 1 and 2');
    expect(stretchName(rope, 1)).toBe('anchors 2 and 3');
    expect(stretchName(rope, 2)).toBe('anchor 4');
    expect(stretchName({ ...rope, layout: null }, 1)).toBe('pair 2');
  });
});
