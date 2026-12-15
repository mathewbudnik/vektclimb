// K6 task 2: a voided send leaves every history reader and stays in every game and ledger reader.
// Fixture: Ada has a live V3 and a voided V9; each group below asserts the V9 is gone and the V3 is still there.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { FeedResponseSchema, SessionDetailSchema } from '@vekt/shared';
import { dnaClimbs } from '../src/dna';
import { suggestions } from '../src/feed/suggest';
import { gradeBadges } from '../src/grade';
import { GymRoom } from '../src/gym-room';
import type { Env } from '../src/index';
import { app } from '../src/index';
import { placementSends } from '../src/placement';
import { liveClimbs } from '../src/setter/reports';
import { d1 } from './d1';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const TODAY = '2026-11-18'; // NOW is 12:00 Chicago
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const stub = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {}, rebuild: async () => [], applyAscents: async () => [] };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => stub };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.11.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );
const get = async (path: string, cookie?: string) => {
  const res = await call('GET', path, undefined, cookie);
  expect(res.status).toBe(200);
  return res.json();
};

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
type P = Awaited<ReturnType<typeof player>>;

const climb = (label: string, grade: number) => {
  const id = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', 's1', ${seq}, 0, 0, '${label}', ${grade}, '#7f0f7e', '[]', 0)`);
  return id;
};
/** A counted send of its own climb; `voided` adds the ascent_voids row the DELETE route writes. */
const send = (user: string, label: string, grade: number, { at = NOW - HOUR, voided = false, climbId = climb(label, grade), repeat = 0 }: { at?: number; voided?: boolean; climbId?: string; repeat?: number } = {}) => {
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'ca${seq}', '${user}', '${climbId}', 's1', 'w1', 'sst', 'vekt', 0, ${repeat}, 'CORE', ${at}, ${at}, 'verified', 1)`);
  f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${seq}', '${user}', 'sst', 30, 'send', '${id}', ${at})`);
  if (voided) f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${id}', '${user}', 'ca${seq}', ${NOW})`);
  return { id, climbId };
};

/** Ada: a live V3 and a voided V9, both today. */
async function seed() {
  const ada = await player('Ada');
  const live = send(ada.id, 'V3', 3, { at: NOW - 2 * HOUR });
  const gone = send(ada.id, 'V9', 9, { at: NOW - HOUR, voided: true });
  return { ada, live, gone };
}
const text = (v: unknown) => JSON.stringify(v);

describe('history readers leave a voided send out', () => {
  it('sessions list and session detail show one climb; a day with only a voided send is no session', async () => {
    const { ada } = await seed();
    const list = (await get('/api/me/sessions', ada.cookie)) as { sessions: { climbs: { grade: string }[] }[] };
    expect(list.sessions.flatMap((s) => s.climbs.map((c) => c.grade))).toEqual(['V3']);

    const detail = SessionDetailSchema.parse(await get(`/api/sessions/${ada.id}/sst/${TODAY}`, ada.cookie));
    expect(detail.sends).toBe(1);
    expect(detail.climbs.map((c) => c.grade)).toEqual(['V3']);
    expect(detail.hardest).toBe('V3');

    const cy = await player('Cy');
    send(cy.id, 'V8', 8, { voided: true });
    expect((await call('GET', `/api/sessions/${cy.id}/sst/${TODAY}`, undefined, cy.cookie)).status).toBe(404);
    expect((await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, cy.cookie)).status).toBe(404);
    expect((await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, ada.cookie)).status).toBe(200);
  });

  it('the owner session page tells which sends can move day, and only for the owner', async () => {
    const { ada } = await seed();
    const bo = await player('Bo');
    const own = SessionDetailSchema.parse(await get(`/api/sessions/${ada.id}/sst/${TODAY}`, ada.cookie));
    expect(own.climbs.map((c) => c.canMoveDay)).toEqual([false]); // the live send took territory
    f.db.exec(`update ascents set counts_for_territory = 0, reason = 'game_off' where user_id = '${ada.id}'`);
    const free = SessionDetailSchema.parse(await get(`/api/sessions/${ada.id}/sst/${TODAY}`, ada.cookie));
    expect(free.climbs.map((c) => c.canMoveDay)).toEqual([true]);
    f.db.exec(`update ascents set hold_until = ${NOW + HOUR} where user_id = '${ada.id}'`);
    const held = SessionDetailSchema.parse(await get(`/api/sessions/${ada.id}/sst/${TODAY}`, ada.cookie));
    expect(held.climbs.map((c) => c.canMoveDay ?? 'x')).toEqual([false]);
    f.db.exec(`update ascents set hold_until = null where user_id = '${ada.id}'`);
    const other = SessionDetailSchema.parse(await get(`/api/sessions/${ada.id}/sst/${TODAY}`, bo.cookie));
    expect(other.climbs.map((c) => 'canMoveDay' in c)).toEqual([false]);
  });

  it('progress, weeks and the sent ticks omit it', async () => {
    const { ada, live, gone } = await seed();
    const prog = (await get('/api/me/progress', ada.cookie)) as { pyramid: { grade: string; count?: number; sends?: number }[]; bests?: unknown };
    expect(text(prog)).not.toMatch(/"grade":9|"hardest":9|"value":9/);
    expect(text(prog)).toContain('"hardest":3');
    // A climber whose only send was deleted has the same weeks as one who never sent.
    const cy = await player('Cy');
    const zed = await player('Zed');
    send(cy.id, 'V8', 8, { voided: true });
    expect(await get('/api/me/weeks', cy.cookie)).toEqual(await get('/api/me/weeks', zed.cookie));
    expect(await get('/api/me/weeks', ada.cookie)).not.toEqual(await get('/api/me/weeks', zed.cookie));
    const sent = (await get('/api/me/sent?gym=sst', ada.cookie)) as { climbIds: string[] };
    expect(sent.climbIds).toEqual([live.climbId]);
    expect(sent.climbIds).not.toContain(gone.climbId);
  });

  it('a voided climb can be tried and bookmarked again; the tag route and the climb page see no send', async () => {
    const { ada, live, gone } = await seed();
    expect((await call('POST', `/api/climbs/${gone.climbId}/tries`, { delta: 1 }, ada.cookie)).status).toBe(200);
    expect((await call('POST', `/api/climbs/${live.climbId}/tries`, { delta: 1 }, ada.cookie)).status).toBe(409);
    const mine = (await get('/api/me/climbs?gym=sst', ada.cookie)) as { climbs: Record<string, { tries: number }> };
    expect(mine.climbs[gone.climbId]?.tries).toBe(1);
    expect(mine.climbs[live.climbId]).toBeUndefined();

    const bad = await call('PUT', `/api/climbs/${gone.climbId}/tag`, { terrain: 'terrain-slab', hold: 'holds-crimp', movement: 'movement-dyno' }, ada.cookie);
    expect(bad.status).toBe(403);
    expect(await bad.json()).toEqual({ error: 'no_send' });

    const pageGone = (await get(`/api/climbs/${gone.climbId}`, ada.cookie)) as { youSent: boolean; recentSenders: unknown[]; sends: number };
    expect(pageGone).toMatchObject({ youSent: false, recentSenders: [], sends: 0 });
    const pageLive = (await get(`/api/climbs/${live.climbId}`, ada.cookie)) as { youSent: boolean; sends: number };
    expect(pageLive).toMatchObject({ youSent: true, sends: 1 });
  });

  it('the export leaves it out', async () => {
    const { ada, gone, live } = await seed();
    const out = (await get('/api/me/export', ada.cookie)) as { ascents: { id: string }[] };
    expect(out.ascents.map((a) => a.id)).toEqual([live.id]);
    expect(out.ascents.map((a) => a.id)).not.toContain(gone.id);
  });

  it('another climber\'s feed, the crew feed and the inbox leave it out', async () => {
    const { ada } = await seed();
    const bo = await player('Bo');
    expect((await call('POST', `/api/follows/${ada.id}`, undefined, bo.cookie)).status).toBe(200);
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', '${ada.id}', 0)`);
    for (const id of [ada.id, bo.id]) f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${id}', 0)`);

    const feed = FeedResponseSchema.parse(await get('/api/feed', bo.cookie));
    const sessionCards = feed.cards.filter((c) => c.type === 'session');
    expect(sessionCards.length).toBeGreaterThan(0);
    expect(text(sessionCards)).not.toContain('V9');
    expect(text(sessionCards)).toContain('V3');

    const crew = (await get('/api/crews/mine', bo.cookie)) as { feed: { targetId: string; label: string }[] };
    expect(crew.feed.map((i) => i.label)).toEqual(['V3']);

    const inbox = (await get('/api/me/inbox', bo.cookie)) as { items: { kind: string }[] };
    const crewSends = text(inbox.items.filter((i) => i.kind === 'crew_send'));
    expect(crewSends).toContain('V3');
    expect(crewSends).not.toContain('V9');
  });

  it('a grade milestone ignores a deleted harder send before the window', async () => {
    const ada = await player('Ada');
    const bo = await player('Bo');
    await call('POST', `/api/follows/${bo.id}`, undefined, ada.cookie);
    send(bo.id, 'V3', 3, { at: NOW - 40 * DAY });
    send(bo.id, 'V9', 9, { at: NOW - 35 * DAY, voided: true });
    send(bo.id, 'V5', 5, { at: NOW - 3 * DAY });
    const feed = FeedResponseSchema.parse(await get('/api/feed', ada.cookie));
    const grades = feed.cards.filter((c) => c.type === 'milestone' && c.kind === 'grade');
    expect(grades.map((g) => (g as { value: string }).value)).toEqual(['V5']);
  });

  it('who-to-follow does not count a voided send', async () => {
    const me = await player('Me');
    const cy = await player('Cy');
    const ed = await player('Ed');
    send(me.id, 'V2', 2);
    send(cy.id, 'V8', 8, { voided: true });
    send(ed.id, 'V4', 4);
    const out = await suggestions(d1(f.db), me.id, 'sst', NOW);
    expect(out.map((p) => p.userId)).toEqual([ed.id]);
  });

  it('the grade badge and the DNA climbs ignore it', async () => {
    const { ada, live } = await seed();
    const badges = await gradeBadges(d1(f.db), 'sst', [ada.id], NOW, DEFAULT_CONFIG);
    expect(badges.get(ada.id)?.hardest).toBe(3);
    const dna = await dnaClimbs(d1(f.db), ada.id, NOW);
    expect(dna.map((c) => c.climbId)).toEqual([live.climbId]);
  });

  it('setter reports count distinct senders without it', async () => {
    const { live, gone } = await seed();
    const rows = await liveClimbs(d1(f.db), 'sst', NOW);
    const sends = (id: string) => rows.find((r) => r.id === id)?.sends;
    expect(sends(live.climbId)).toBe(1);
    expect(sends(gone.climbId)).toBe(0);
  });
});

describe('a re-log after a delete reads as the one send', () => {
  it('the grade badge and the crew feed show a repeat whose unique send was deleted', async () => {
    const ada = await player('Ada');
    const bo = await player('Bo');
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', '${ada.id}', 0)`);
    for (const id of [ada.id, bo.id]) f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${id}', 0)`);
    const gone = send(ada.id, 'V9', 9, { voided: true });
    send(ada.id, 'V9', 9, { climbId: gone.climbId, repeat: 1, at: NOW - 30 * 60_000 });
    expect(((await get('/api/me', ada.cookie)) as { grade: { hardest: number | null } }).grade.hardest).toBe(9);
    const crew = (await get('/api/crews/mine', bo.cookie)) as { feed: { label: string }[] };
    expect(crew.feed.map((i) => i.label)).toEqual(['V9']);
    const inbox = (await get('/api/me/inbox', bo.cookie)) as { items: { kind: string }[] };
    expect(text(inbox.items.filter((i) => i.kind === 'crew_send'))).toContain('V9');
  });
});

describe('the profile counts', () => {
  it('styles leave out a voided send', async () => {
    f.db.exec(`update gyms set config_json = json_set(config_json, '$.styles', json('{"byTag":{},"byWall":{"w1":"SLAB"}}'))`);
    const ada = await player('Ada');
    send(ada.id, 'V3', 3);
    send(ada.id, 'V9', 9, { voided: true });
    const p = (await get('/api/me/profile', ada.cookie)) as { styles: Record<string, number> };
    expect(p.styles.SLAB).toBe(1);
  });
});

describe('game and ledger readers still see a voided send', () => {
  it('placement, the territory rebuild and the unlock rows do not change', async () => {
    const ada = await player('Ada');
    const bo = await player('Bo');
    const mine = send(ada.id, 'V9', 9, { at: NOW - HOUR });
    send(bo.id, 'V3', 3, { climbId: mine.climbId, at: NOW - 3 * HOUR });
    const storage = new Map<string, unknown>();
    const state = {
      id: { name: 'sst' },
      storage: {
        get: async (k: string) => storage.get(k),
        put: async (k: string | Record<string, unknown>, v?: unknown) => {
          if (typeof k === 'string') storage.set(k, v);
          else for (const [key, val] of Object.entries(k)) storage.set(key, val);
        },
        delete: async (keys: string[]) => keys.forEach((k) => storage.delete(k)),
        list: async ({ prefix }: { prefix: string }) => new Map([...storage].filter(([k]) => k.startsWith(prefix))),
        getAlarm: async () => null,
        setAlarm: async () => {},
      },
      getWebSockets: () => [],
    } as unknown as DurableObjectState;
    const room = new GymRoom(state, { DB: d1(f.db) } as Env);

    await room.rebuild('sst');
    const layersBefore = (await room.getState('sst')).layers;
    const placedBefore = await placementSends(d1(f.db), ada.id, 'sst', NOW, DEFAULT_CONFIG);
    const meBefore = (await get('/api/me', ada.cookie)) as { tier: unknown; grade: { hardest: number | null } };
    expect(layersBefore.length).toBeGreaterThan(0);

    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${mine.id}', '${ada.id}', 'ca-void', ${NOW})`);

    await room.rebuild('sst');
    expect((await room.getState('sst')).layers).toEqual(layersBefore);
    expect(await placementSends(d1(f.db), ada.id, 'sst', NOW, DEFAULT_CONFIG)).toEqual(placedBefore);
    expect(placedBefore.map((p) => p.grade)).toEqual([9]);
    // The tier is not recomputed down; the grade badge is history, so it drops the deleted send.
    const meAfter = (await get('/api/me', ada.cookie)) as { tier: unknown; grade: { hardest: number | null } };
    expect(meAfter.tier).toEqual(meBefore.tier);
    expect([meBefore.grade.hardest, meAfter.grade.hardest]).toEqual([9, null]);
  });

  it('logging a deleted unique climb again shows as that climb\'s one send, with no second XP row', async () => {
    const ada = await player('Ada');
    const gone = send(ada.id, 'V4', 4, { voided: true });
    const res = await call(
      'POST',
      '/api/log',
      { gym: 'sst', sends: [{ clientId: '11111111-1111-4111-8111-111111111111', climbId: gone.climbId, isFlash: false, isRepeat: false, tappedAt: NOW - 60_000, geo: null }] },
      ada.cookie,
    );
    expect(res.status).toBe(200);
    expect(f.db.prepare("select is_repeat from ascents where client_id = '11111111-1111-4111-8111-111111111111'").get()).toEqual({ is_repeat: 1 });
    expect(f.db.prepare("select count(*) n from xp_ledger where kind = 'send'").get()).toEqual({ n: 1 });
    expect(text(await get('/api/me/progress', ada.cookie))).toContain('"hardest":4');
    expect(((await get(`/api/climbs/${gone.climbId}`, ada.cookie)) as { youSent: boolean }).youSent).toBe(true);
    expect((await get('/api/me/sent?gym=sst', ada.cookie)) as { climbIds: string[] }).toEqual({ climbIds: [gone.climbId], flashedIds: [] });
  });
});
