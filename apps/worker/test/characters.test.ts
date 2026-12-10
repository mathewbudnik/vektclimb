// Game characters: the rulebook (decideSends), then the whole thing against a real GymRoom on the node:sqlite D1.
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type Tier } from '@vekt/engine';
import { GAME_CHARACTERS, isCharacterId, type GameCharacter, type LayerStateDTO } from '@vekt/shared';
import { ensureBounties } from '../src/bounties';
import { LEFT_ALONE_MS, MAX_PIECES, MAX_SENDS_PER_PIECE, SEND_EVERY_MS, decideSends, runCharacters, type CharClimb, type CharSend } from '../src/characters';
import { GymRoom } from '../src/gym-room';
import { inboxItems } from '../src/inbox/items';
import { ensureWeek } from '../src/league';
import { app, type Env } from '../src/index';
import { publicNames, publicPlayers } from '../src/names';
import { d1, migratedDb } from './d1';
import { addPlayer, fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 10, 18, 18, 0, 0);
const ORIGIN = 'http://localhost';

// ---------- the rulebook ----------

const layer = (wall: string, tier: Tier, holder: string | null, live = 0): LayerStateDTO => ({
  key: wall, unit: wall, unitKind: 'wall', heldPct: 1, contested: false, fading: false,
  holder: holder ? { userId: holder, displayName: holder } : null,
  standings: holder ? [{ userId: holder, displayName: holder, live }] : [],
});
const ch = (id: string, tier: Tier, home: string): GameCharacter => ({ id, name: id, tier, home, ink: 'teal' });
const climb = (id: string, wallId: string, tier: Tier = 'BASE'): CharClimb => ({ id, wallId, setId: `set-${wallId}`, tier });
const walls = [{ id: 'w1', named: 'Arch' }, { id: 'w2', named: 'Geo' }, { id: 'w3', named: null }];
const base = {
  roster: [ch('char-x-1', 'BASE', 'Geo')],
  layers: [] as LayerStateDTO[],
  walls,
  climbs: [climb('c1', 'w1'), climb('c2', 'w2'), climb('c3', 'w3')],
  sends: [] as CharSend[],
  now: T0,
  active: {},
  sendPoints: 100,
  holderSentAt: {} as Record<string, number>,
};
/** The real holder of w2 last sent there eight days ago: left alone. */
const left = { 'w2': T0 - 8 * DAY };
const sent = (wall: string, climbId: string, at = T0 - 30 * HOUR, who = 'char-x-1'): CharSend => ({
  characterId: who, wallId: wall, setId: `set-${wall}`, climbId, tier: 'BASE', effectiveAt: at, live: true,
});
const wallsPicked = (over: Partial<typeof base>) => decideSends({ ...base, ...over }).map((p) => p.climb.wallId);

describe('decideSends', () => {
  it('takes an open piece on its home wall first', () => {
    expect(wallsPicked({})).toEqual(['w2']);
  });

  it('with no home piece in tier, takes the first open piece in the gym order', () => {
    expect(wallsPicked({ climbs: [climb('c1', 'w1'), climb('c3', 'w3')] })).toEqual(['w1']);
  });

  it('an open piece beats one left alone, but a home piece left alone beats an open piece elsewhere', () => {
    const held = layer('w2', 'BASE', 'real', 90);
    expect(wallsPicked({ layers: [held], holderSentAt: left })).toEqual(['w2']); // home, left alone, 100 > 90
    expect(wallsPicked({ layers: [held], holderSentAt: left, climbs: [climb('c1', 'w1'), climb('c2', 'w2')], roster: [ch('char-x-1', 'BASE', 'Arch')] })).toEqual(['w1']); // home open first
  });

  it('only takes a piece left alone that the send puts strictly ahead of (a tie is not enough)', () => {
    expect(wallsPicked({ layers: [layer('w2', 'BASE', 'real', 100)], holderSentAt: left, climbs: [climb('c2', 'w2')] })).toEqual([]);
    expect(wallsPicked({ layers: [layer('w2', 'BASE', 'real', 99.9)], holderSentAt: left, climbs: [climb('c2', 'w2')] })).toEqual(['w2']);
  });

  it('a holder who sent on the piece within a week keeps it, however few points they have', () => {
    const c = [climb('c2', 'w2')];
    expect(LEFT_ALONE_MS).toBe(7 * DAY);
    expect(wallsPicked({ layers: [layer('w2', 'BASE', 'real', 50)], holderSentAt: { 'w2': T0 - 7 * DAY + 1 }, climbs: c })).toEqual([]);
    expect(wallsPicked({ layers: [layer('w2', 'BASE', 'real', 50)], holderSentAt: { 'w2': T0 - 7 * DAY }, climbs: c })).toEqual(['w2']);
    expect(wallsPicked({ layers: [layer('w2', 'BASE', 'real', 50)], climbs: c })).toEqual([]); // no record of the holder's send: left as it is
  });

  it('never targets a piece another character holds', () => {
    expect(wallsPicked({ layers: [layer('w2', 'BASE', 'char-y-1', 50)], holderSentAt: left, climbs: [climb('c2', 'w2')] })).toEqual([]);
  });

  it('never has more than two sends on one piece', () => {
    const two = [sent('w2', 'c2'), sent('w2', 'c9')];
    expect(MAX_SENDS_PER_PIECE).toBe(2);
    expect(wallsPicked({ sends: two, layers: [layer('w2', 'BASE', 'real', 10)], holderSentAt: left, climbs: [climb('c2', 'w2'), climb('c8', 'w2')] })).toEqual([]);
  });

  it('a second send on a piece is 200 points: it beats 150 left alone but not 200', () => {
    const one = [sent('w2', 'c9')];
    const c = [climb('c2', 'w2')];
    expect(wallsPicked({ sends: one, layers: [layer('w2', 'BASE', 'real', 150)], holderSentAt: left, climbs: c })).toEqual(['w2']);
    expect(wallsPicked({ sends: one, layers: [layer('w2', 'BASE', 'real', 200)], holderSentAt: left, climbs: c })).toEqual([]);
  });

  it('skips a climb it has already sent', () => {
    expect(wallsPicked({ sends: [sent('w2', 'c2')], layers: [layer('w2', 'BASE', null)] , climbs: [climb('c2', 'w2')] })).toEqual([]);
  });

  it('sends at most once in 20 hours', () => {
    expect(SEND_EVERY_MS).toBe(20 * HOUR);
    expect(wallsPicked({ sends: [sent('w3', 'c9', T0 - 19 * HOUR)] })).toEqual([]);
    expect(wallsPicked({ sends: [sent('w3', 'c9', T0 - 21 * HOUR)] })).toEqual(['w2']);
  });

  it('never holds more than four pieces', () => {
    const held = ['a', 'b', 'c', 'd'].map((w) => layer(w, 'BASE', 'char-x-1', 100));
    expect(MAX_PIECES).toBe(4);
    expect(wallsPicked({ layers: held })).toEqual([]);
    expect(wallsPicked({ layers: held.slice(0, 3) })).toEqual(['w2']);
  });

  it('a character holds at most MAX_PIECES walls in total, across tiers', () => {
    const held = ['a', 'b', 'c', 'd'].map((w) => layer(w, 'BASE', 'char-x-1', 100));
    expect(wallsPicked({ layers: held, climbs: [climb('c2', 'w2'), climb('ca', 'a', 'CORE')] })).toEqual([]); // a fifth wall: none, in any tier
    expect(wallsPicked({ layers: held.slice(0, 3), climbs: [climb('c2', 'w2')] })).toEqual(['w2']);
  });

  it('all characters together hold at most MAX_PIECES walls in the gym', () => {
    const roster = [ch('char-x-1', 'BASE', 'Geo'), ch('char-y-1', 'BASE', 'Geo')];
    const held = (n: number) => ['a', 'b', 'c', 'd'].slice(0, n).map((w, i) => layer(w, 'BASE', i % 2 ? 'char-y-1' : 'char-x-1', 100));
    expect(wallsPicked({ roster, layers: held(4) })).toEqual([]); // 2 + 2 held: nobody takes a fifth wall
    expect(wallsPicked({ roster, layers: held(3) })).toEqual(['w2']); // 3 held: one takes a fourth, then the gym is full
  });

  it("a tier's characters sit out when 8 real players were active in it, and only that tier", () => {
    expect(wallsPicked({ active: { BASE: 8 } })).toEqual([]);
    expect(wallsPicked({ active: { BASE: 7 } })).toEqual(['w2']);
    expect(wallsPicked({ active: { CORE: 40 } })).toEqual(['w2']);
  });

  it('two characters never pick the same piece in one run', () => {
    const roster = [ch('char-x-1', 'BASE', 'Geo'), ch('char-x-2', 'BASE', 'Geo')];
    expect(decideSends({ ...base, roster }).map((p) => [p.characterId, p.climb.wallId])).toEqual([['char-x-1', 'w2'], ['char-x-2', 'w1']]);
  });
});

// ---------- the whole thing ----------

class FakeStorage {
  data = new Map<string, unknown>();
  alarm: number | null = null;
  async get(k: string) {
    return this.data.get(k);
  }
  async put(k: string | Record<string, unknown>, v?: unknown) {
    if (typeof k === 'string') this.data.set(k, v);
    else for (const [key, val] of Object.entries(k)) this.data.set(key, val);
  }
  async delete(keys: string[]) {
    for (const k of keys) this.data.delete(k);
  }
  async list({ prefix }: { prefix: string }) {
    return new Map([...this.data].filter(([k]) => k.startsWith(prefix)));
  }
  async getAlarm() {
    return this.alarm;
  }
  async setAlarm(t: number) {
    this.alarm = t;
  }
}

let db: DatabaseSync;
let r: GymRoom;
let env: Env;
let seq = 0;

const setCharacters = (on: boolean) =>
  db.exec(`update gyms set config_json = '${JSON.stringify({ ...DEFAULT_CONFIG, characters: on })}' where id = 'sst'`);

/** One live BASE wall per name, each on its own turf set with four V1 climbs; walls stay in the order given. */
function addWalls(names: string[]) {
  names.forEach((name, i) => {
    const w = `w-${name}`;
    db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('${w}', 'sst', '${name}', '[]', '{}', ${i})`);
    db.exec(`insert into sets (id, wall_id, status, started_at) values ('s-${name}', '${w}', 'turf', ${T0 - 20 * DAY})`);
    for (const n of [1, 2, 3, 4]) {
      db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values ('${name}-${n}', 's-${name}', ${n}, 0, 0, 'V1', 1, '#000')`);
    }
  });
}

/** A real player's counting BASE send; the room takes it up through applyAscents. */
async function realSend(user: string, wall: string, climbId: string, at = Date.now() - HOUR, isFlash = false) {
  const id = `r${++seq}`;
  db.prepare(
    `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, hold_until, counts_for_territory)
     values (?, ?, ?, ?, ?, ?, 'sst', 'vekt', ?, 0, 'BASE', ?, ?, 'verified', null, 1)`,
  ).run(id, `c-${id}`, user, climbId, `s-${wall}`, `w-${wall}`, isFlash ? 1 : 0, at, at);
  return r.applyAscents([
    { id, userId: user, climbId, wallId: `w-${wall}`, setId: `s-${wall}`, tierAtSend: 'BASE', isFlash, isRepeat: false, effectiveAt: at, countsForTerritory: true },
  ]);
}

const layerOf = async (wall: string) => (await r.getState()).layers.find((l) => l.key === `w-${wall}`);
const charSends = () => db.prepare('select character_id, wall_id, climb_id, effective_at from character_sends order by effective_at, rowid').all() as Array<{ character_id: string; wall_id: string; climb_id: string; effective_at: number }>;
/** The room's 15 minute alarm (a fresh score), then the cron's job. */
const tick = async (at: number) => {
  vi.setSystemTime(at);
  await r.rebuild();
  await runCharacters(env, at);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  db = migratedDb();
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('sst', 'sst', 'SST', 'America/Chicago', 29.77, -95.37, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  const storage = new FakeStorage();
  r = new GymRoom({ id: { name: 'sst' }, storage, getWebSockets: () => [] } as unknown as DurableObjectState, { DB: d1(db) } as Env);
  env = { DB: d1(db), GYM_ROOM: { idFromName: (n: string) => n, get: () => r } } as unknown as Env;
  db.exec(`insert into players (id, display_name) values ('ua', 'Ada'), ('ub', 'Bo')`);
});
afterEach(() => vi.useRealTimers());

describe('game characters', () => {
  it('a game-off gym gets no character sends', async () => {
    addWalls(['Arch']);
    setCharacters(true);
    vi.setSystemTime(T0);
    await r.rebuild();
    await runCharacters({ ...env, GAME_OFF_GYMS: 'sst' } as Env, T0);
    expect(charSends()).toHaveLength(0);
    await runCharacters(env, T0);
    expect(charSends()).toHaveLength(1);
  });

  it('take and lose: a character takes an open piece, a climber takes it with one flash, and the character wins it back once the climber has left it alone for a week', async () => {
    addWalls(['Arch']);
    setCharacters(true);
    await tick(T0);
    expect(charSends()).toHaveLength(1);
    expect(await layerOf('Arch')).toMatchObject({ holder: { userId: 'char-sst-base-1', displayName: 'Pebble', character: true } });
    expect(db.prepare('select display_name, is_character, show_name from players where id = ?').get('char-sst-base-1')).toEqual({ display_name: 'Pebble', is_character: 1, show_name: 1 });

    await realSend('ua', 'Arch', 'Arch-1', T0 - HOUR, true);
    expect((await layerOf('Arch'))!.holder!.userId).toBe('ua'); // a flash is 120 against 100

    await tick(T0 + 6 * DAY); // Ada sent here within the week: nothing moves, and her 120 has not faded
    expect(charSends()).toHaveLength(1);
    expect((await layerOf('Arch'))!.standings[0]).toMatchObject({ userId: 'ua', live: 120 });

    await tick(T0 + 8 * DAY); // left alone for a week: the character's second send makes 200
    await r.rebuild();
    expect(charSends()).toHaveLength(2);
    expect(await layerOf('Arch')).toMatchObject({ holder: { userId: 'char-sst-base-1', character: true } });
    expect(db.prepare("select user_id, prev_user_id from layer_events where type = 'lost' and user_id = 'ua'").all()).toEqual([{ user_id: 'ua', prev_user_id: 'char-sst-base-1' }]);

    const [item] = (await inboxItems(env.DB, 'ua', { since: 0, now: T0 + 8 * DAY, selectedGym: 'sst', leagueGyms: 'selected', limit: 10 })).filter((i) => i.kind === 'wall_taken');
    expect(item!.title).toContain('Pebble (game character) took');
  });

  it('re-sending the same climb does not keep a character off: only a new climb counts as coming back', async () => {
    addWalls(['Arch']);
    setCharacters(true);
    await tick(T0);
    await realSend('ua', 'Arch', 'Arch-1', T0 - HOUR, true);
    // A repeat five days on, stored the way the log route stores one.
    db.prepare(
      `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, hold_until, counts_for_territory)
       values ('rep1', 'c-rep1', 'ua', 'Arch-1', 's-Arch', 'w-Arch', 'sst', 'vekt', 0, 1, 'BASE', ?, ?, 'verified', null, 1)`,
    ).run(T0 + 5 * DAY, T0 + 5 * DAY);
    await tick(T0 + 8 * DAY);
    await r.rebuild();
    expect(charSends()).toHaveLength(2);
    expect((await layerOf('Arch'))!.holder!.userId).toBe('char-sst-base-1');
  });

  it('a holder with an old send at one tier and a recent send at another is not left alone', async () => {
    addWalls(['Arch']);
    setCharacters(true);
    await tick(T0);
    await realSend('ua', 'Arch', 'Arch-1', T0 - HOUR, true); // BASE
    db.prepare(
      `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, hold_until, counts_for_territory)
       values ('core1', 'c-core1', 'ua', 'Arch-1', 's-Arch', 'w-Arch', 'sst', 'vekt', 0, 0, 'CORE', ?, ?, 'verified', null, 1)`,
    ).run(T0 + 6 * DAY, T0 + 6 * DAY);
    await tick(T0 + 8 * DAY);
    expect(charSends()).toHaveLength(1);
    expect((await layerOf('Arch'))!.holder!.userId).toBe('ua');
  });

  it('a piece held with two sends is safe: weeks on, the character has not taken it back and nothing has faded', async () => {
    addWalls(['Arch']);
    setCharacters(true);
    await tick(T0);
    await realSend('ua', 'Arch', 'Arch-1', T0 - HOUR);
    await realSend('ua', 'Arch', 'Arch-2', T0 - HOUR);
    for (const d of [8, 16, 30]) await tick(T0 + d * DAY);
    expect(charSends()).toHaveLength(1);
    expect((await layerOf('Arch'))!.standings[0]).toMatchObject({ userId: 'ua', live: 200 });
  });

  it('hold pay reads only real holders: a character\'s piece is left out', async () => {
    addWalls(['Arch', 'Geo', 'Slab', 'Cave']); // the three BASE characters take the first three
    setCharacters(true);
    await tick(T0);
    await realSend('ua', 'Cave', 'Cave-1', T0 - HOUR);
    expect((await r.getState()).layers.filter((l) => l.holder?.character)).toHaveLength(3);
    expect(await r.heldAt(T0 + DAY)).toEqual([{ userId: 'ua', wallId: 'w-Cave', tier: 'BASE' }]);
    expect(await r.heldAt(T0 - 2 * HOUR)).toEqual([]); // as at the close: a send from then on is left out
  });

  it('a character never lands in the ascents table', async () => {
    addWalls(['Arch', 'Geo']);
    setCharacters(true);
    await tick(T0);
    expect(db.prepare('select count(*) as n from ascents').get()).toEqual({ n: 0 });
  });

  it('no pay: a character holding at the week close gets no podium, hold bounty, ledger row or league row', async () => {
    addWalls(['Arch']);
    db.exec(`insert into regions (id, gym_id, name, wall_ids_json, override) values ('r1', 'sst', 'Arch', '["w-Arch"]', 0)`);
    setCharacters(true);
    await tick(T0);
    await realSend('ub', 'Arch', 'Arch-3', T0); // Bo has a send in the section too: a tie, which the lower id holds
    expect((await layerOf('Arch'))!.holder!.userId).toBe('char-sst-base-1');
    const podium = await r.podiumAt(T0 - 48 * HOUR, T0 + HOUR);
    expect(podium.map((p) => p.userId)).toEqual(['ub']);
    expect(podium[0]).toMatchObject({ place: 1 });
    expect(await r.holdBountiesAt(T0 - 48 * HOUR, T0 + HOUR, [{ bountyId: 'b1', wallId: 'w-Arch', tier: 'BASE' }])).toEqual([]);

    // Even if the room handed a character over, neither close would pay it.
    const week = Date.UTC(2026, 10, 16, 6);
    db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no) values ('sst', ${week}, 'ub', 0, 0)`);
    db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, reward_xp, share_xp, created_at) values ('b1', 'sst', ${week}, 'BASE', 'hold', 'h1', 'w-Arch', 40, 0, ${week})`);
    const later = week + 8 * DAY;
    await ensureBounties(env.DB, 'sst', later, {
      layers: async () => [],
      holdPay: async () => [{ bountyId: 'b1', userId: 'char-sst-base-1' }, { bountyId: 'b1', userId: 'ub' }],
    });
    await ensureWeek(env.DB, 'sst', later, async () => [
      { userId: 'char-sst-base-1', regionId: 'r1', tier: 'BASE', place: 1, xp: 30 },
      { userId: 'ub', regionId: 'r1', tier: 'BASE', place: 2, xp: 20 },
    ]);
    expect(db.prepare("select user_id, kind from xp_ledger order by user_id, kind").all()).toEqual([{ user_id: 'ub', kind: 'bounty' }, { user_id: 'ub', kind: 'podium' }]);
    expect(db.prepare("select count(*) as n from league_members where user_id like 'char-%'").get()).toEqual({ n: 0 });
  });

  it('off: nothing is inserted, and the room scores as before even with a character send on file', async () => {
    addWalls(['Arch']);
    await tick(T0);
    expect(db.prepare('select count(*) as n from players where is_character = 1').get()).toEqual({ n: 0 });
    expect(charSends()).toEqual([]);
    db.exec(`insert into players (id, display_name, is_character) values ('char-sst-base-1', 'Pebble', 1)`);
    db.exec(`insert into character_sends (id, character_id, gym_id, wall_id, set_id, climb_id, tier, effective_at) values ('k1', 'char-sst-base-1', 'sst', 'w-Arch', 's-Arch', 'Arch-1', 'BASE', ${T0 - HOUR})`);
    await r.rebuild();
    expect(await layerOf('Arch')).toBeUndefined();
    setCharacters(true);
    await r.rebuild();
    expect((await layerOf('Arch'))!.holder).toMatchObject({ userId: 'char-sst-base-1', character: true });
  });

  it('steps aside: with 8 real players active in a tier, its characters make no send', async () => {
    addWalls(['Arch', 'Geo']);
    setCharacters(true);
    for (let i = 0; i < 8; i++) {
      db.exec(`insert into players (id, display_name) values ('p${i}', 'P${i}')`);
      await realSend(`p${i}`, 'Arch', `Arch-${(i % 4) + 1}`, T0 - 13 * DAY);
    }
    await tick(T0);
    expect(charSends()).toEqual([]);
    vi.setSystemTime(T0 + 2 * DAY); // the 14 day window moves past all eight
    await tick(T0 + 2 * DAY);
    expect(charSends().length).toBeGreaterThan(0);
  });

  it('modest: over weeks of runs, no character has more than 2 sends on a piece, 4 pieces held or two sends in 20 hours', async () => {
    addWalls(['Arch', 'Geo', 'Pearl Portside', 'Wave', 'Cave', 'Slab']);
    setCharacters(true);
    await realSend('ua', 'Arch', 'Arch-1', T0 - 10 * DAY);
    await realSend('ua', 'Arch', 'Arch-2', T0 - 10 * DAY);
    for (let h = 0; h < 40 * 24; h += 7) {
      await tick(T0 + h * HOUR);
      await r.rebuild();
      const sends = charSends();
      const held = new Map<string, number>();
      for (const l of (await r.getState()).layers) if (l.holder && isCharacterId(l.holder.userId)) held.set(l.holder.userId, (held.get(l.holder.userId) ?? 0) + 1);
      expect(Math.max(0, ...held.values())).toBeLessThanOrEqual(4);
      for (const c of GAME_CHARACTERS.sst!) {
        const mine = sends.filter((s) => s.character_id === c.id);
        for (const wall of new Set(mine.map((s) => s.wall_id))) expect(mine.filter((s) => s.wall_id === wall).length).toBeLessThanOrEqual(2);
        mine.slice(1).forEach((s, i) => expect(s.effective_at - mine[i]!.effective_at).toBeGreaterThanOrEqual(20 * HOUR));
      }
    }
    expect(charSends().length).toBeGreaterThan(3);
  });

  it('the label: a game character is never hidden or nameless, and reads as one in sentences', async () => {
    addWalls(['Arch']);
    setCharacters(true);
    await tick(T0);
    // Whatever happens to the row, the name shows: private, deleted, held, even a blank flag.
    db.exec(`update players set show_name = 0, deleted_at = ${T0} where id = 'char-sst-base-1'`);
    db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', 'char-sst-base-1', ${T0})`);
    expect((await publicPlayers(env.DB, ['char-sst-base-1'])).get('char-sst-base-1')).toMatchObject({ name: 'Pebble', character: true });
    expect((await publicNames(env.DB, ['char-sst-base-1'])).get('char-sst-base-1')).toBe('Pebble (game character)');
    expect((await publicPlayers(env.DB, ['ua'])).get('ua')!.character).toBeUndefined();
  });
});

describe('a climber against a game character, through the real routes', () => {
  it('POST /api/log takes the piece, /state labels the character, and after the climber leaves it alone for a week the inbox says who took it', async () => {
    addWalls(['Arch']);
    setCharacters(true);
    // Open every day and placed where the phone is, so the sends count for territory.
    const all = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, ['00:00', '23:59']]));
    db.prepare('update gyms set lat = ?, lng = ?, open_hours_json = ? where id = ?').run(29.7712244, -95.3774621, JSON.stringify(all), 'sst');
    Object.assign(env, { ENVIRONMENT: 'preview', KAYA_IMPORT_ENABLED: 'false', BETTER_AUTH_SECRET: 's'.repeat(64), PREVIEW_LOGIN_KEY: 'a'.repeat(32) });
    await tick(T0);
    expect((await layerOf('Arch'))!.holder!.userId).toBe('char-sst-base-1');

    const call = (method: 'GET' | 'POST', path: string, body?: unknown, cookie?: string) =>
      app.request(`${ORIGIN}${path}`, { method, headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++seq}`, ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }, env);
    const login = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name: 'Real' });
    const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    expect((await call('POST', '/api/me/profile', { displayName: 'Real', birthYear: 1990 }, cookie)).status).toBe(200);
    const { id: me } = db.prepare("select id from players where display_name = 'Real'").get() as { id: string };

    const sendOf = (climbId: string) => ({ clientId: crypto.randomUUID(), climbId, isFlash: true, isRepeat: false, tappedAt: Date.now() - 60_000, geo: { lat: 29.7712244, lng: -95.3774621, accuracy: 20 } });
    const res = await call('POST', '/api/log', { gym: 'sst', sends: [sendOf('Arch-2')] }, cookie); // one flash: 120 against the character's 100
    expect(res.status).toBe(200);
    const body = (await res.json()) as { accepted: { countsForTerritory: boolean; reason?: string }[]; rejected: unknown[] };
    expect(body.rejected).toEqual([]);
    expect(body.accepted.map((a) => [a.countsForTerritory, a.reason ?? null])).toEqual([[true, null]]);

    // The public state: the climber holds it, and the character below them is still labelled.
    const state = (await (await call('GET', '/api/gyms/sst/state')).json()) as { layers: LayerStateDTO[] };
    const arch = state.layers.find((l) => l.key === 'w-Arch')!;
    expect(arch.holder!.userId).toBe(me);
    expect(arch.standings.find((x) => x.userId === 'char-sst-base-1')).toMatchObject({ displayName: 'Pebble', character: true, live: 100 });
    // A character has nothing to be told and nothing to be paid.
    expect(db.prepare("select count(*) as n from xp_ledger where user_id like 'char-%'").get()).toEqual({ n: 0 });

    await tick(T0 + 8 * DAY); // the climber has left the piece alone for a week
    await r.rebuild();
    expect((await layerOf('Arch'))!.holder!.userId).toBe('char-sst-base-1');
    // A session lasts a week, so the climber signs in again (the same name is the same player).
    const again = (await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name: 'Real' })).headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const inbox = (await (await call('GET', '/api/me/inbox?gym=sst', undefined, again)).json()) as { items: { kind: string; title: string; detail: string; cta?: string; href?: string }[] };
    const lost = inbox.items.filter((i) => i.kind === 'wall_taken');
    expect(lost.map((i) => i.title)).toEqual([expect.stringContaining('Pebble (game character) took')]);
    // The lost-wall report: 120 against the character's 200, so one more send takes it back, and the row opens the piece.
    expect(lost[0]).toMatchObject({ detail: '1 more send takes it back', cta: 'Take it back', href: '/?gym=sst&wall=w-Arch' });

    // Taking it back through the log route: the same row now says so and offers nothing more.
    vi.setSystemTime(T0 + 8 * DAY + HOUR);
    expect((await call('POST', '/api/log', { gym: 'sst', sends: [{ ...sendOf('Arch-3'), isFlash: false }] }, again)).status).toBe(200);
    expect((await layerOf('Arch'))!.holder!.userId).toBe(me);
    const after = (await (await call('GET', '/api/me/inbox?gym=sst', undefined, again)).json()) as typeof inbox;
    const row = after.items.find((i) => i.kind === 'wall_taken')!;
    expect(row.detail).toBe('You took it back');
    expect(row.cta).toBeUndefined();
  });
});

describe('a comeback send, through the real routes', () => {
  it('re-logging a climb three weeks on counts once for the piece; before that, and after it, a re-log adds nothing', async () => {
    addWalls(['Arch']);
    const all = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, ['00:00', '23:59']]));
    db.prepare('update gyms set lat = ?, lng = ?, open_hours_json = ? where id = ?').run(29.7712244, -95.3774621, JSON.stringify(all), 'sst');
    Object.assign(env, { ENVIRONMENT: 'preview', KAYA_IMPORT_ENABLED: 'false', BETTER_AUTH_SECRET: 's'.repeat(64), PREVIEW_LOGIN_KEY: 'a'.repeat(32) });
    const call = (method: 'GET' | 'POST', path: string, body?: unknown, cookie?: string) =>
      app.request(`${ORIGIN}${path}`, { method, headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.9.1.${++seq}`, ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }, env);
    const signIn = async () => (await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name: 'Real' })).headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    expect((await call('POST', '/api/me/profile', { displayName: 'Real', birthYear: 1990 }, await signIn())).status).toBe(200);
    const logArch1 = async () => {
      const res = await call('POST', '/api/log', { gym: 'sst', sends: [{ clientId: crypto.randomUUID(), climbId: 'Arch-1', isFlash: false, isRepeat: false, tappedAt: Date.now() - 60_000, geo: { lat: 29.7712244, lng: -95.3774621, accuracy: 20 } }] }, await signIn());
      expect(res.status).toBe(200);
      await r.rebuild();
      return (await layerOf('Arch'))!.standings[0]!.live;
    };
    expect(await logArch1()).toBe(100);
    vi.setSystemTime(T0 + 20 * DAY);
    expect(await logArch1()).toBe(100); // not three weeks yet
    vi.setSystemTime(T0 + 22 * DAY);
    expect(await logArch1()).toBe(200); // the comeback
    vi.setSystemTime(T0 + 50 * DAY);
    expect(await logArch1()).toBe(200); // only once
    // A re-send pays no XP: the ledger has the first send only.
    expect(db.prepare("select count(*) as n from xp_ledger where kind = 'send'").get()).toEqual({ n: 1 });
  });
});

describe('safety routes refuse a game character', () => {
  it('POST /api/reports and POST /api/blocks answer 400 for a character', async () => {
    const f = fixture();
    addPlayer(f.db, 'char-sst-base-1', 'Pebble');
    f.db.exec(`update players set is_character = 1 where id = 'char-sst-base-1'`);
    const call = (path: string, body: unknown, cookie?: string) =>
      app.request(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++seq}`, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }, f.env);
    const login = await call('/api/auth/preview', { key: 'a'.repeat(32), name: 'Real' });
    const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    await call('/api/me/profile', { displayName: 'Real', birthYear: 1990 }, cookie);
    const report = await call('/api/reports', { targetType: 'player', targetId: 'char-sst-base-1', reason: 'harassment' }, cookie);
    expect(report.status).toBe(400);
    expect((await report.json()) as unknown).toEqual({ error: 'invalid', field: 'targetId' });
    const block = await call('/api/blocks', { userId: 'char-sst-base-1' }, cookie);
    expect(block.status).toBe(400);
    expect(f.db.prepare('select count(*) as n from blocks').get()).toEqual({ n: 0 });
    expect(f.db.prepare('select count(*) as n from reports').get()).toEqual({ n: 0 });
  });
});
