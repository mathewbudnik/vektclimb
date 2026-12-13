// The practice copy of a gym (plan row 1.20): made from the real gym's walls and the climbs that are up, reset to a
// fresh copy, and walled off. Nothing done in it changes a real row, reaches climbers, sends a push or leaves the worker.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClimbEdit, SetterClimb } from '@vekt/shared';
import type { Snapshot } from '../src/db/snapshot';
import { gameOn } from '../src/game';
import { pushSweep } from '../src/push/sweep';
import { makeDueRuns } from '../src/setter/autoReports';
import { pushNotices } from '../src/setter/notify';
import { runSync } from '../src/sync/apply';
import { gymOnTurn } from '../src/sync/scheduled';
import { fixtureSource } from '../src/sync/source';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const API = '/api/setter';
let f: SetterFixture;
let boss: { cookie: string; email: string; id: string };
let jo: { cookie: string; email: string; id: string };
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  f = setterFixture();
  boss = await owner(f);
  jo = await f.signIn('jo');
  f.addStaff(jo.email, 'setter');
  f.db.exec(`insert into regions (id, gym_id, name, wall_ids_json) values ('r1', 'sst', 'Arch / Cave', '["w1","w2"]')`);
  f.db.exec(`update walls set source_id = '10', polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]', region_id = 'r1' where id = 'w1'`);
  f.db.exec(`update walls set source_id = '20', polyline_json = '[[0,50],[100,50]]', label_at_json = '[50,50]', region_id = 'r1' where id = 'w2'`);
  f.db.exec(`update gyms set pads_json = '{"r1":{"outline":[[0,0],[9,0],[9,9]],"lips":[]}}' where id = 'sst'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW}), ('s2', 'w2', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature, kaya_ascent_total) values
    ('c1', 's1', 'a', 0, 10, 0, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0, 5),
    ('c2', 's1', 'b', 1, 60, 0, 'V2', 2, '#22aa44', '#22aa44', '[]', 0, 5),
    ('c3', 's2', 'c', 0, 30, 50, 'V6', 6, '#7f0f7e', '#7f0f7e', '[]', 0, 5)`);
  f.db.exec(`insert into setter_walls (wall_id, label) values ('w1', 'Big Arch')`);
  // Both have used the real gym once, so their staff rows are settled before any "before" picture is taken.
  await f.call('GET', `${API}/gyms/sst`, undefined, boss.cookie);
  await f.call('GET', `${API}/gyms/sst`, undefined, jo.cookie);
  fetchMock = vi.fn(async () => new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

// Sign-in bookkeeping changes on its own and says nothing about gym data.
const SKIP = new Set(['session', 'verification', 'preview_login_attempts', 'd1_migrations']);
/** Every row of every table, as text. */
function picture(): Set<string> {
  const tables = (f.db.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all() as { name: string }[]).map((t) => t.name);
  const out = new Set<string>();
  for (const t of tables) {
    if (SKIP.has(t)) continue;
    for (const row of f.db.prepare(`select * from "${t}"`).all()) out.add(`${t} ${JSON.stringify(row)}`);
  }
  return out;
}
/** The rows of `before` that are gone or changed now. */
const lost = (before: Set<string>): string[] => {
  const now = picture();
  return [...before].filter((r) => !now.has(r));
};
const count = (sql: string) => (f.db.prepare(sql).get() as { n: number }).n;
const get = async (path: string, cookie = jo.cookie) => (await f.call('GET', `${API}${path}`, undefined, cookie)).json();
const open = (cookie = jo.cookie) => f.call('POST', `${API}/gyms/sst/practice`, {}, cookie);
const practiceWalls = async (cookie = jo.cookie) => (await get('/gyms/sst-practice', cookie)).walls as { id: string; name: string; climbs: number }[];
const edit = (climb: SetterClimb, change: Partial<ClimbEdit>): ClimbEdit => ({
  version: climb.version, colorId: climb.colorId, grade: climb.grade, status: climb.status, setterIds: climb.setterIds, tags: climb.tags,
  risk: climb.risk, intensity: climb.intensity, complexity: climb.complexity, notes: climb.notes, name: climb.name, gem: climb.gem,
  benchmark: climb.benchmark, points: climb.points, pin: climb.pin, dateSet: climb.dateSet, ...change,
});

/** A setter's afternoon in the practice copy: add, regrade, delete, strip, and set a wall afresh. */
async function play(cookie = jo.cookie) {
  const [arch, cave] = await practiceWalls(cookie);
  const wall = await get(`/walls/${arch!.id}`, cookie);
  const climbs = wall.current.climbs as SetterClimb[];
  const colorId = climbs[0]!.colorId;
  const added = await f.call('POST', `${API}/climbs`, { setId: wall.current.id, colorId, grade: 5 }, cookie);
  expect(added.status).toBe(200);
  expect((await f.call('PUT', `${API}/climbs/${climbs[0]!.id}`, edit(climbs[0]!, { grade: 9, pin: [12, 3] }), cookie)).status).toBe(200);
  expect((await f.call('DELETE', `${API}/climbs/${climbs[1]!.id}`, undefined, cookie)).status).toBe(200);
  const caveWall = await get(`/walls/${cave!.id}`, cookie);
  expect((await f.call('POST', `${API}/climbs/strip`, { ids: [caveWall.current.climbs[0].id] }, cookie)).status).toBe(200);
  const reset = await f.call(
    'POST', `${API}/walls/${cave!.id}/sets`,
    { name: 'Practice reset', setDate: NOW, notes: null, distribution: [{ colorId, counts: { '3': 2 } }], setNow: true }, cookie,
  );
  expect(reset.status).toBe(200);
  return { arch: arch!, cave: cave!, addedId: (await added.json()).id as string };
}

describe('making the copy', () => {
  it('copies the real gym’s walls and the climbs that are up, ready for every setter tool', async () => {
    const res = await open();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ slug: 'sst-practice' });
    const gym = await get('/gyms/sst-practice');
    expect(gym).toMatchObject({ slug: 'sst-practice', name: 'SST (practice)', runByVekt: true });
    expect(gym.walls.map((w: { name: string; climbs: number }) => [w.name, w.climbs])).toEqual([['Big Arch', 2], ['Cave', 1]]);
    expect(gym.walls.map((w: { id: string }) => w.id)).not.toContain('w1');
    const floor = await get('/gyms/sst-practice/floor');
    expect(floor.walls[0]).toMatchObject({ polyline: [[0, 0], [100, 0]] });
    expect(floor.walls[0].climbs.map((c: { grade: number; pin: number[] }) => [c.grade, c.pin])).toEqual([[4, [10, 0]], [2, [60, 0]]]);
    expect(floor.pads).toEqual([[[0, 0], [9, 0], [9, 9]]]);
  });

  it('a climb whose tag was stored as a bare number (older Plastic imports) comes over as a list, so the map still draws', async () => {
    f.db.exec("update climbs set style_tags_json = '252' where id = 'c1'");
    await open();
    const floor = await get('/gyms/sst-practice/floor');
    expect(floor.walls[0].climbs.map((c: { tags: string[] }) => c.tags)).toEqual([['252'], []]);
  });

  it('carries no Plastic ids, so the sync has nothing to match', async () => {
    await open();
    expect(count("select count(*) as n from walls w join gyms g on g.id = w.gym_id where g.slug = 'sst-practice'")).toBe(2);
    expect(count("select count(*) as n from walls w join gyms g on g.id = w.gym_id where g.slug = 'sst-practice' and w.source_id is not null")).toBe(0);
    expect(count(`select count(*) as n from climbs c join sets s on s.id = c.set_id join walls w on w.id = s.wall_id join gyms g on g.id = w.gym_id
      where g.slug = 'sst-practice' and (c.source_id is not null or c.kaya_ascent_total is not null)`)).toBe(0);
    expect(count("select count(*) as n from gyms where slug = 'sst-practice' and source_slug is not null")).toBe(0);
  });

  it('opening it again gives the same copy, not a second one', async () => {
    await open();
    const first = await practiceWalls();
    await open(boss.cookie);
    expect(await practiceWalls()).toEqual(first);
    expect(count("select count(*) as n from gyms where slug like '%practice%'")).toBe(1);
  });

  it('shows as its own gym card for everyone on the real gym’s team', async () => {
    const mine = (await get('/me')).gyms;
    expect(mine).toEqual([
      { slug: 'sst', name: 'SST', role: 'setter' },
      { slug: 'sst-practice', name: 'SST (practice)', role: 'setter', practice: true },
    ]);
    await open();
    expect((await get('/me')).gyms).toEqual(mine);
    expect((await get('/me', boss.cookie)).gyms.map((g: { slug: string }) => g.slug)).toEqual(['sst', 'sst-practice']);
  });

  it('there is no practice copy of a practice copy', async () => {
    await open();
    expect((await f.call('POST', `${API}/gyms/sst-practice/practice`, {}, jo.cookie)).status).toBe(404);
  });
});

describe('who gets in', () => {
  it('only the real gym’s team', async () => {
    const nia = await f.signIn('nia');
    expect((await open(nia.cookie)).status).toBe(403);
    await open();
    expect((await f.call('GET', `${API}/gyms/sst-practice`, undefined, nia.cookie)).status).toBe(403);
    expect((await f.call('GET', `${API}/gyms/sst-practice`, undefined, jo.cookie)).status).toBe(200);
  });

  it('someone added to the real gym after the copy was made gets in', async () => {
    await open();
    const kit = await f.signIn('kit');
    f.addStaff(kit.email, 'setter');
    expect((await f.call('GET', `${API}/gyms/sst-practice`, undefined, kit.cookie)).status).toBe(200);
    expect((await get('/gyms/sst-practice/staff')).map((s: { email: string }) => s.email)).toContain(kit.email);
  });

  it('someone removed from the real gym is out of the practice copy too', async () => {
    await open();
    expect((await f.call('GET', `${API}/gyms/sst-practice`, undefined, jo.cookie)).status).toBe(200);
    f.db.prepare("update setter_staff set removed_at = 1 where gym_id = 'sst' and email = ?").run(jo.email);
    expect((await f.call('GET', `${API}/gyms/sst-practice`, undefined, jo.cookie)).status).toBe(403);
  });

  it('the team is the real gym’s: nobody is added or removed in the practice copy', async () => {
    await open();
    const add = await f.call('POST', `${API}/gyms/sst-practice/staff`, { email: 'new@vekt.test', name: 'New', role: 'setter' }, boss.cookie);
    expect(add.status).toBe(409);
    expect(await add.json()).toEqual({ error: 'practice_team' });
    const joRow = (await get('/gyms/sst-practice/staff', boss.cookie)).find((s: { email: string }) => s.email === jo.email);
    expect((await f.call('DELETE', `${API}/gyms/sst-practice/staff/${joRow.id}`, undefined, boss.cookie)).status).toBe(409);
    expect((await f.call('PUT', `${API}/gyms/sst-practice/staff/${joRow.id}/role`, { role: 'admin' }, boss.cookie)).status).toBe(409);
  });
});

describe('nothing done in the practice copy touches the real gym', () => {
  it('every row that existed before is still there, unchanged', async () => {
    const before = picture();
    const climberBefore = await (await f.call('GET', '/api/gyms/sst')).text();
    await open();
    await play();
    expect(lost(before)).toEqual([]);
    expect(await (await f.call('GET', '/api/gyms/sst')).text()).toBe(climberBefore);
    expect((await get('/gyms/sst')).walls.map((w: { id: string; climbs: number }) => [w.id, w.climbs])).toEqual([['w1', 2], ['w2', 1]]);
  });

  it('the play itself lands in the practice copy', async () => {
    await open();
    const { arch, cave } = await play();
    const archNow = (await get(`/walls/${arch.id}`)).current.climbs as SetterClimb[];
    expect(archNow.map((c) => c.grade).sort()).toEqual([5, 9]);
    expect(((await get(`/walls/${cave.id}`)).current.climbs as SetterClimb[]).map((c) => c.grade)).toEqual([3, 3]);
  });

  it('writes no sends, XP, banked sets or climber notices', async () => {
    await open();
    await play();
    for (const t of ['ascents', 'xp_ledger', 'bank_events', 'banners', 'new_set_ready', 'push_sent', 'events']) {
      expect([t, count(`select count(*) as n from ${t}`)]).toEqual([t, 0]);
    }
  });

  it('a wall set in the practice copy is never marked as a new set for climbers', async () => {
    await open();
    const [arch] = await practiceWalls();
    const at = Date.now();
    // the same fresh set on a real wall and on a practice wall, then the cron sweep
    for (const [id, wall] of [['fresh-real', 'w1'], ['fresh-practice', arch!.id]] as const) {
      f.db.prepare("insert into sets (id, wall_id, status, started_at) values (?, ?, 'turf', ?)").run(id, wall, at);
      f.db.prepare("insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature) values (?, ?, 0, 1, 1, 'V1', 1, '#000', '#000', '[]', 0)").run(`${id}-c`, id);
    }
    await pushSweep(f.env, at + 1000);
    expect((f.db.prepare('select set_id from new_set_ready').all() as { set_id: string }[]).map((r) => r.set_id)).toEqual(['fresh-real']);
  });

  it('sends nothing out: no request to Plastic or anywhere else', async () => {
    await open();
    await play();
    await f.call('POST', `${API}/gyms/sst/practice/reset`, {}, jo.cookie);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('climbers never see it', () => {
  it('the climber gym routes answer not found', async () => {
    await open();
    for (const path of ['', '/state', '/crews', '/live', '/page']) {
      expect([path, (await f.call('GET', `/api/gyms/sst-practice${path}`, undefined, jo.cookie)).status]).toEqual([path, 404]);
    }
    expect((await f.call('GET', '/api/gyms/sst')).status).toBe(200);
  });

  it('a practice climb can’t be opened or logged from the climber side, even by a setter', async () => {
    await open();
    const { addedId } = await play();
    const liveId = (f.db.prepare('select live_climb_id as id from setter_climbs where id = ?').get(addedId) as { id: string }).id;
    expect(liveId).toBeTruthy();
    expect((await f.call('GET', `/api/climbs/${liveId}`, undefined, jo.cookie)).status).toBe(404);
    // Jo is a climber too, with a profile, so only the practice copy stands in the way.
    expect((await f.call('POST', '/api/me/profile', { displayName: 'Jo', birthYear: 1990 }, jo.cookie)).status).toBe(200);
    const log = await f.call('POST', '/api/log', { gym: 'sst-practice', sends: [{ clientId: crypto.randomUUID(), climbId: liveId, isFlash: false, isRepeat: false, tappedAt: Date.now(), geo: null }] }, jo.cookie);
    expect(log.status).toBe(404);
    expect(count('select count(*) as n from ascents')).toBe(0);
  });

  it('the territory game is never on in a practice copy', () => {
    expect(gameOn({}, 'sst')).toBe(true);
    expect(gameOn({}, 'sst-practice')).toBe(false);
    expect(gameOn({ GAME_OFF_GYMS: '' }, 'sst-practice-old-123')).toBe(false);
  });
});

describe('the Plastic sync and the practice copy leave each other alone', () => {
  const practiceRows = () =>
    [...picture()].filter((r) => r.includes('sst-practice') || /"(id|wall_id|set_id|gym_id)":"p[0-9a-f]{8}-/.test(r)).sort();

  it('a sync of the real gym applies there and changes nothing in the copy', async () => {
    await open();
    await play();
    const copy = practiceRows();
    expect(copy.length).toBeGreaterThan(10);
    const climb = (sourceId: string, wallSourceId: string, x: number) => ({
      sourceId, wallSourceId, wallName: wallSourceId, grade: 'V3', gradeId: '3', consensus: null, holdColor: '#000', holdColor2: null,
      setDate: '2026-11-18T10:00:00.000Z', pin: [x, 0], ascentCount: 5, wallSetId: '1', tagIds: [], stripped: false,
    });
    const snap = {
      gym: { slug: 'sst', sourceSlug: 'x', name: 'SST', capturedAt: '2026-11-18T00:00:00.000Z', frame: [1000, 1000] },
      walls: [
        { sourceId: '10', name: 'Arch', setDate: '2026-11-18', labelAt: [0, 0], polyline: [[0, 0], [300, 0]] },
        { sourceId: '20', name: 'Cave', setDate: '2026-11-18', labelAt: [0, 0], polyline: [[0, 0], [300, 0]] },
      ],
      climbs: [climb('a', '10', 10), climb('b', '10', 60), climb('new', '10', 90), climb('c', '20', 30)],
    } as unknown as Snapshot;
    const sum = await runSync(f.env, fixtureSource(snap), NOW);
    expect(sum).toMatchObject({ frozen: false, added: 1, removed: 0, walls: 2 });
    expect(count("select count(*) as n from climbs where set_id = 's1' and removed_at is null")).toBe(3);
    expect(practiceRows()).toEqual(copy);
  });

  it('the sync’s rotation never lands on a practice copy', () => {
    const slugs = new Set(Array.from({ length: 12 }, (_, i) => gymOnTurn(NOW + i * 1_800_000).slug as string));
    expect([...slugs].some((s) => s.includes('practice'))).toBe(false);
  });
});

describe('copy the real gym again', () => {
  it('gives a fresh copy of the real gym as it is now, and the real gym is untouched', async () => {
    const before = picture();
    await open();
    const { arch } = await play();
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
      values ('c4', 's2', 'd', 1, 80, 50, 'V1', 1, '#22aa44', '#22aa44', '[]', 0)`);
    const res = await f.call('POST', `${API}/gyms/sst/practice/reset`, {}, jo.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ slug: 'sst-practice' });
    const walls = await practiceWalls();
    expect(walls.map((w) => [w.name, w.climbs])).toEqual([['Big Arch', 2], ['Cave', 2]]);
    expect(walls.map((w) => w.id)).not.toContain(arch.id);
    expect(lost(before)).toEqual([]);
  });

  it('the old copy is out of reach and there is still one practice card', async () => {
    await open();
    const { arch } = await play();
    await f.call('POST', `${API}/gyms/sst/practice/reset`, {}, jo.cookie);
    expect(count("select count(*) as n from gyms where slug = 'sst-practice'")).toBe(1);
    const old = f.db.prepare("select slug from gyms where slug like 'sst-practice-%'").get() as { slug: string };
    expect((await f.call('GET', `${API}/gyms/${old.slug}`, undefined, boss.cookie)).status).toBe(404);
    expect((await f.call('GET', `${API}/walls/${arch.id}`, undefined, boss.cookie)).status).toBe(404);
    expect((await get('/me', boss.cookie)).gyms.map((g: { slug: string }) => g.slug)).toEqual(['sst', 'sst-practice']);
  });

  it('is for the real gym’s team only, and makes the copy when there is none yet', async () => {
    const nia = await f.signIn('nia');
    expect((await f.call('POST', `${API}/gyms/sst/practice/reset`, {}, nia.cookie)).status).toBe(403);
    expect((await f.call('POST', `${API}/gyms/sst/practice/reset`, {}, jo.cookie)).status).toBe(200);
    expect((await practiceWalls()).length).toBe(2);
  });
});

describe('the practice copy never notifies', () => {
  const notice = (id: string, gymId: string, staffId: string) =>
    f.db.prepare("insert into setter_notices (id, gym_id, staff_id, kind, text, link, created_at) values (?, ?, ?, 'task', 'Wash the jugs', '/setter', 0)").run(id, gymId, staffId);

  it('a setter’s phone gets a push for the real gym and none for the practice copy', async () => {
    await open();
    await get('/gyms/sst-practice');
    const toB64url = (b: Uint8Array) => Buffer.from(b).toString('base64url');
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    f.env.VAPID_PUBLIC_KEY = toB64url(new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer));
    f.env.VAPID_PRIVATE_KEY = ((await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey).d!;
    f.env.VAPID_SUBJECT = 'mailto:push@vekt.invalid';
    const p256dh = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
    const sub = await f.call('POST', `${API}/push/subscribe`, { endpoint: 'https://push.example.com/jo', keys: { p256dh, auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }, jo.cookie);
    expect(sub.status).toBe(200);
    const staff = f.db.prepare('select s.id, g.slug from setter_staff s join gyms g on g.id = s.gym_id where s.email = ?').all(jo.email) as { id: string; slug: string }[];
    const real = staff.find((s) => s.slug === 'sst')!;
    const copy = staff.find((s) => s.slug === 'sst-practice')!;
    const copyGym = (f.db.prepare("select id from gyms where slug = 'sst-practice'").get() as { id: string }).id;
    notice('n-copy', copyGym, copy.id);
    await pushNotices(f.env, ['n-copy']);
    expect(fetchMock).not.toHaveBeenCalled();
    notice('n-real', 'sst', real.id);
    await pushNotices(f.env, ['n-real']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('automated reports never run for a practice copy', async () => {
    await open();
    const copyGym = (f.db.prepare("select id from gyms where slug = 'sst-practice'").get() as { id: string }).id;
    f.db.prepare("insert into setter_report_configs (id, gym_id, name, period, created_at) values ('rc1', ?, 'Monthly', 'month', 0)").run(copyGym);
    f.db.exec("insert into setter_report_configs (id, gym_id, name, period, created_at) values ('rc2', 'sst', 'Monthly', 'month', 0)");
    f.db.exec("insert into setter_gyms (gym_id, run_by_vekt, adopted_at) values ('sst', 1, 0)");
    await makeDueRuns(f.env, NOW + 40 * 86_400_000);
    expect(f.db.prepare('select config_id from setter_report_runs').all()).toEqual([{ config_id: 'rc2' }]);
  });
});
