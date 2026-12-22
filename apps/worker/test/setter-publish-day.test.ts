// Round 4, track P: two statuses, publishing a whole day, and the forgotten climb that is kept back and published later.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;

beforeEach(() => {
  f = setterFixture();
});

describe('migration 0055', () => {
  it('pending set statuses 2–4 become 1 and 6 becomes 5; past sets untouched', () => {
    const set = (id: string, wall: string, status: string) =>
      f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('${id}', 'sst', '${wall}', 'x', 1, '${status}', 0)`);
    set('pend', 'w1', 'pending');
    set('cur', 'w2', 'current');
    set('old', 'w1', 'past');
    for (const s of ['pend', 'cur', 'old']) {
      for (let status = 1; status <= 7; status++) {
        f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, created_at, updated_at) values ('${s}${status}', '${s}', 'w1', ${status}, 0, 0)`);
      }
    }
    const sql = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../migrations/0055_setter_statuses.sql'), 'utf8');
    f.db.exec(sql.replaceAll('--> statement-breakpoint', ''));
    const statuses = (s: string) => (f.db.prepare('select status from setter_climbs where set_id = ? order by id').all(s) as { status: number }[]).map((r) => r.status);
    expect(statuses('pend')).toEqual([1, 1, 1, 1, 5, 5, 7]);
    expect(statuses('cur')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(statuses('old')).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

const DATE = '2026-11-18';
const API = '/api/setter';
type Who = { cookie: string; staffId: string };

describe('publishing the day', () => {
  let boss: Who;
  let ana: Who;
  let ben: Who;
  let green: string;
  let w1: { set: string; v3: string; v5: string; blank: string }; // The Arch: a green V3, a green V5 and a green climb with no grade
  let w2: { set: string; ids: string[] }; // Cave: two green V4s

  const staffAs = async (name: string, role: 'admin' | 'setter' = 'setter'): Promise<Who> => {
    const s = await f.signIn(name);
    const staffId = crypto.randomUUID();
    f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, role);
    return { cookie: s.cookie, staffId };
  };
  const notices = (w: Who) => f.db.prepare('select kind, text, link from setter_notices where staff_id = ? order by text').all(w.staffId) as { kind: string; text: string; link: string }[];
  /** Complete, with a spot, and held by `who` when given. */
  const finish = (id: string, who?: Who) => f.db.prepare('update setter_climbs set status = 5, pin_x = 10, pin_y = 0, claimed_by = coalesce(?, claimed_by) where id = ?').run(who?.staffId ?? null, id);
  const hold = (id: string, who: Who) => f.db.prepare('update setter_climbs set pin_x = 20, pin_y = 0, claimed_by = ? where id = ?').run(who.staffId, id);
  const row = (id: string) => f.db.prepare('select live_climb_id is not null as live, version from setter_climbs where id = ?').get(id) as { live: number; version: number };
  const setStatus = (id: string) => (f.db.prepare('select status from setter_sets where id = ?').get(id) as { status: string }).status;
  const publishDay = (w: Who = boss) => f.call('POST', `${API}/gyms/sst/day/${DATE}/publish`, {}, w.cookie);
  const ready = async (w: Who = boss) => (await f.call('GET', `${API}/gyms/sst/day/${DATE}/ready`, undefined, w.cookie)).json();
  const mapGrades = async () => ((await (await f.call('GET', '/api/gyms/sst')).json()).climbs as { grade: string }[]).map((c) => c.grade).sort();
  const edit = async (id: string, w: Who, change: Record<string, unknown>, version?: number) => {
    const c = await (await f.call('GET', `${API}/climbs/${id}`, undefined, w.cookie)).json();
    const body = Object.fromEntries(['version', 'colorId', 'grade', 'status', 'setterIds', 'tags', 'risk', 'intensity', 'complexity', 'notes', 'name', 'gem', 'benchmark', 'points', 'pin', 'dateSet'].map((k) => [k, c[k]]));
    return f.call('PUT', `${API}/climbs/${id}`, { ...body, ...change, ...(version === undefined ? {} : { version }) }, w.cookie);
  };

  beforeEach(async () => {
    const o = await owner(f);
    f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]'`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
      values ('c1', 's1', 'p1', 0, 10, 20, 'V9', 9, '#7f0f7e', '#7f0f7e', '[]', 0)`);
    await f.call('POST', `${API}/gyms/sst/adopt`, {}, o.cookie);
    f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
    const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name: 'Green', hex: '#22aa44' }, o.cookie)).json();
    green = list.find((c: { name: string }) => c.name === 'Green').id;
    const d = await (
      await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, {
        rev: await dayRev(f, 'sst', DATE, o.cookie),
        walls: [
          { wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 1, '5': 1, none: 1 } }] },
          { wallId: 'w2', distribution: [{ colorId: green, counts: { '4': 2 } }] },
        ],
      }, o.cookie)
    ).json();
    const wall = (id: string) => d.walls.find((w: { id: string }) => w.id === id).set as { id: string; climbs: { id: string; grade: number | null }[] };
    const a = wall('w1');
    w1 = { set: a.id, v3: a.climbs.find((c) => c.grade === 3)!.id, v5: a.climbs.find((c) => c.grade === 5)!.id, blank: a.climbs.find((c) => c.grade === null)!.id };
    w2 = { set: wall('w2').id, ids: wall('w2').climbs.map((c) => c.id) };
    boss = { cookie: o.cookie, staffId: d.me };
    ana = await staffAs('ana');
    ben = await staffAs('ben');
  });

  it('the ready read counts what would go live and lists the rest with why, for any staff', async () => {
    finish(w1.v3, ana);
    hold(w1.blank, ben);
    const r = await ready(ana);
    expect(r.date).toBe(DATE);
    const arch = r.walls.find((w: { wallId: string }) => w.wallId === 'w1');
    expect(arch).toMatchObject({ setId: w1.set, status: 'pending', ready: 1 });
    expect(arch.problems.map((p: { climbId: string }) => p.climbId).sort()).toEqual([w1.v5, w1.blank].sort());
    expect(arch.problems.find((p: { climbId: string }) => p.climbId === w1.blank)).toEqual({
      climbId: w1.blank, problems: ['not_complete', 'no_grade'], color: { name: 'Green', hex: '#22aa44', hex2: null, retired: false }, grade: 'V?', holder: ben.staffId, holderName: 'ben', canPublish: false,
    });
    expect(r.walls.find((w: { wallId: string }) => w.wallId === 'w2').ready).toBe(0);
  });

  it('publish day publishes every wall set that day in one call', async () => {
    finish(w1.v3, ana);
    finish(w1.v5, ana);
    f.db.prepare('update setter_climbs set grade = 2 where id = ?').run(w1.blank);
    finish(w1.blank, ben);
    for (const id of w2.ids) finish(id, ben);
    const res = await publishDay();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ published: [{ wallId: 'w1', climbs: 3 }, { wallId: 'w2', climbs: 2 }], heldBack: [] });
    expect([setStatus(w1.set), setStatus(w2.set)]).toEqual(['current', 'current']);
    expect(await mapGrades()).toEqual(['V2', 'V3', 'V4', 'V4', 'V5']);
    // each holder is told once, with every wall that went live; the publisher is not
    expect(notices(ana)).toEqual([{ kind: 'live', text: 'owner published the day: The Arch, Cave. It’s live on the map.', link: `/setter/sst/day/${DATE}` }]);
    expect(notices(ben)).toHaveLength(1);
    expect(notices(boss)).toEqual([]);
  });

  it('a wall that fails to go up does not stop the others, and the answer names it', async () => {
    finish(w1.v3, ana);
    for (const id of w2.ids) finish(id, ana);
    f.db.exec("create trigger cut before insert on sets when new.wall_id = 'w1' begin select raise(abort, 'cut off'); end");
    const res = await publishDay();
    f.db.exec('drop trigger cut');
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: 'publish_failed', failed: ['w1'], published: [{ wallId: 'w2', climbs: 2 }] });
    expect([setStatus(w1.set), setStatus(w2.set)]).toEqual(['pending', 'current']);
    expect(notices(ana).filter((n) => n.kind === 'live')).toHaveLength(1); // told by the wall that went up
    expect((await publishDay()).status).toBe(200);
    expect([setStatus(w1.set), setStatus(w2.set)]).toEqual(['current', 'current']);
  });

  it('publish day ignores climbs that are not Complete and bumps the versions it publishes', async () => {
    finish(w1.v3, ana);
    hold(w1.v5, ben);
    const [anaAt, benAt] = [row(w1.v3).version, row(w1.v5).version];
    const out = await (await publishDay()).json();
    expect(out.published).toEqual([{ wallId: 'w1', climbs: 1 }]);
    expect(out.heldBack).toContainEqual({ climbId: w1.v5, wallId: 'w1', problems: ['not_complete'] });
    // Ana's climb went live: a save she started before the publish is refused, so it can't undo what is on the map
    expect(row(w1.v3)).toEqual({ live: 1, version: anaAt + 1 });
    expect((await edit(w1.v3, ana, { notes: 'late' }, anaAt)).status).toBe(409);
    // Ben's wasn't Complete: it stays unpublished and his save still lands
    expect(row(w1.v5)).toEqual({ live: 0, version: benAt });
    expect((await edit(w1.v5, ben, { notes: 'nearly' }, benAt)).status).toBe(200);
    expect(await mapGrades()).toEqual(['V3']);
  });

  it('a forgotten climb’s holder and each admin get an unpublished notice naming it and why; the publisher is not told about their own', async () => {
    const cat = await staffAs('cat', 'admin');
    finish(w1.v3, ana);
    hold(w1.blank, ben); // not Complete, no grade
    hold(w1.v5, boss); // the publisher's own forgotten climb
    await publishDay();
    const link = `/setter/sst/fix/${DATE}`;
    expect(notices(ben).filter((n) => n.kind === 'unpublished')).toEqual([{ kind: 'unpublished', text: 'Your green V? on The Arch isn’t published: not Complete, no grade', link }]);
    expect(notices(cat).filter((n) => n.kind === 'unpublished' && n.text.includes('The Arch'))).toEqual([
      { kind: 'unpublished', text: 'ben’s green V? on The Arch isn’t published: not Complete, no grade', link },
      { kind: 'unpublished', text: 'owner’s green V5 on The Arch isn’t published: not Complete', link },
    ]);
    expect(notices(boss)).toEqual([]);
    expect(notices(ana).map((n) => n.kind)).toEqual(['live']);
  });

  it('a wall with nothing ready stays planned, every climb of it is reported, and its people get one line', async () => {
    finish(w1.v3, ana);
    hold(w2.ids[0]!, ben);
    const out = await (await publishDay()).json();
    expect(out.published).toEqual([{ wallId: 'w1', climbs: 1 }]);
    expect(out.heldBack.filter((h: { wallId: string }) => h.wallId === 'w2').map((h: { climbId: string }) => h.climbId).sort()).toEqual([...w2.ids].sort());
    expect(setStatus(w2.set)).toBe('pending');
    expect(notices(ben).filter((n) => n.text.includes('Cave'))).toEqual([{ kind: 'unpublished', text: 'Cave wasn’t published: none of its 2 climbs are ready', link: `/setter/sst/fix/${DATE}` }]);
  });

  it('publish check names a climb whose colour is retired', async () => {
    finish(w1.v3, ana);
    f.db.prepare('update setter_colors set retired_at = ? where id = ?').run(NOW, green);
    const arch = (await ready()).walls.find((w: { wallId: string }) => w.wallId === 'w1');
    const named = arch.problems.find((p: { climbId: string }) => p.climbId === w1.v3);
    expect(named).toMatchObject({ problems: [], color: { name: 'Green', hex: '#22aa44', retired: true }, grade: 'V3' });
    expect(arch.ready).toBe(1); // a retired colour is still a colour: it is checked and goes live in its colour
    const out = await (await publishDay()).json();
    expect(out.published).toEqual([{ wallId: 'w1', climbs: 1 }]);
    expect(f.db.prepare('select hold_color from climbs where source_id = ?').get(w1.v3)).toEqual({ hold_color: '#22aa44' });
  });

  it('any setter on the crew can publish the day', async () => {
    finish(w1.v3, ana);
    const res = await publishDay(ana);
    expect(res.status).toBe(200);
    expect((await res.json()).published).toEqual([{ wallId: 'w1', climbs: 1 }]);
    expect(setStatus(w1.set)).toBe('current');
  });

  it('publish day is refused at a gym Plastic runs', async () => {
    finish(w1.v3, ana);
    f.db.exec("update setter_gyms set run_by_vekt = 0 where gym_id = 'sst'");
    const res = await publishDay(ana);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'not_run_by_vekt' });
    expect(setStatus(w1.set)).toBe('pending');
  });

  it('a second publish of the same day publishes nothing and says so', async () => {
    finish(w1.v3, ana);
    hold(w1.v5, ben);
    await publishDay();
    const told = (f.db.prepare('select count(*) as n from setter_notices').get() as { n: number }).n;
    const again = await publishDay();
    expect(again.status).toBe(200);
    const out = await again.json();
    expect(out.published).toEqual([]);
    expect(out.heldBack.map((h: { climbId: string }) => h.climbId)).toContain(w1.v5); // still waiting, still listed
    expect((f.db.prepare('select count(*) as n from setter_notices where text not like ?').get('Cave%') as { n: number }).n).toBe(told - notices(ben).filter((n) => n.text.startsWith('Cave')).length);
    expect(await mapGrades()).toEqual(['V3']);
  });

  describe('publishing one climb later', () => {
    const publishOne = (id: string, w: Who) => f.call('POST', `${API}/climbs/${id}/publish`, {}, w.cookie);
    beforeEach(async () => {
      finish(w1.v3, ana);
      hold(w1.blank, ben);
      await publishDay();
    });

    it('the holder publishes a forgotten climb once it is Complete and graded, and it joins the live set', async () => {
      expect((await edit(w1.blank, ben, { grade: 4, status: 5 })).status).toBe(200);
      const at = row(w1.blank).version;
      const res = await publishOne(w1.blank, ben);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ id: w1.blank, live: true, version: at + 1 });
      expect(await mapGrades()).toEqual(['V3', 'V4']);
      const arch = (await ready(ben)).walls.find((w: { wallId: string }) => w.wallId === 'w1');
      expect(arch.problems.map((p: { climbId: string }) => p.climbId)).not.toContain(w1.blank);
      expect(arch.ready).toBe(2);
    });

    it('the ready read marks a fixed climb of a set that is up as publishable', async () => {
      await edit(w1.blank, ben, { grade: 4, status: 5 });
      const arch = (await ready(ben)).walls.find((w: { wallId: string }) => w.wallId === 'w1');
      expect(arch.problems.find((p: { climbId: string }) => p.climbId === w1.blank)).toMatchObject({ problems: [], canPublish: true });
    });

    it('refused while it still fails the check, naming why', async () => {
      const res = await publishOne(w1.blank, ben);
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'not_ready', climbs: [{ climbId: w1.blank, text: 'green V?', problems: ['not_complete', 'no_grade'] }] });
      expect(row(w1.blank).live).toBe(0);
    });

    it('any setter on the crew can publish it, not only its holder', async () => {
      await edit(w1.blank, ben, { grade: 4, status: 5 });
      expect((await publishOne(w1.blank, ana)).status).toBe(200);
      expect(row(w1.blank).live).toBe(1);
    });

    it('refuses a climb that is already live, and one whose set is not up', async () => {
      expect(await (await publishOne(w1.v3, ana)).json()).toEqual({ error: 'already_live' });
      expect(await (await publishOne(w2.ids[0]!, boss)).json()).toEqual({ error: 'not_current' });
    });
  });
});
