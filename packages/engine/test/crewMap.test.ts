import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG as cfg, allocateSections, crewMap, scoreLayers, scoreSends, takeSection } from '../src/index';
import type { Ascent, Climb, Tier, Wall } from '../src/index';

const H = 3_600_000;
const NOW = Date.UTC(2026, 10, 20, 12);
const MONTH_END = Date.UTC(2026, 11, 1);
const GRADE: Record<Tier, number> = { BASE: 1, CORE: 3, PRIME: 5, APEX: 8 };

/** 30 climbs per tier on every wall, ids `${wall}:${tier}:${i}`. */
const climbsFor = (wallIds: string[]): Climb[] =>
  wallIds.flatMap((w) =>
    (['BASE', 'CORE', 'PRIME', 'APEX'] as Tier[]).flatMap((t) =>
      Array.from({ length: 30 }, (_, i) => ({ id: `${w}:${t}:${i}`, wallId: w, setId: 's1', grade: GRADE[t], spatialIndex: i, holdColor: 'red', styleTags: [] })),
    ),
  );

let seq = 0;
/** A send of climb `${wall}:${climbTier}:${i}` by a player of `tier`. */
const send = (user: string, wall: string, tier: Tier, i: number, at: number, o: Partial<Ascent> & { climbTier?: Tier } = {}): Ascent => ({
  id: `a${String(++seq).padStart(5, '0')}`,
  userId: user,
  climbId: `${wall}:${o.climbTier ?? tier}:${i}`,
  wallId: wall,
  setId: 's1',
  tierAtSend: tier,
  isFlash: false,
  isRepeat: false,
  effectiveAt: at,
  countsForTerritory: true,
  ...o,
});

type Setup = {
  ascents: Ascent[];
  regions: Array<{ id: string; wallIds: string[] }>;
  wallList?: Wall[];
  side?: Record<string, string>;
  prev?: Map<string, string>;
  now?: number;
  timeZone?: string;
  cfg?: typeof cfg;
};
const build = ({ ascents, regions, wallList, side = {}, prev = new Map(), now = NOW, timeZone = 'UTC', cfg: c = cfg }: Setup) => {
  const cfg = c;
  const walls: Wall[] = wallList ?? regions.flatMap((r) => r.wallIds.map((id) => ({ id, regionId: r.id })));
  const climbs = climbsFor(walls.map((w) => w.id));
  const turfStartAt = { s1: 0 };
  const sends = scoreSends({ ascents, climbs, cfg, turfStartAt });
  const layers = scoreLayers({ ascents, climbs, walls, cfg, now, turfStartAt });
  const args = { sends, layers, walls, regions, sideOf: (u: string) => side[u] ?? u, prev, cfg, now, timeZone, month: '2026-11', monthEndsAt: MONTH_END };
  return { args, layers, map: crewMap(args), section: (id: string) => crewMap(args).sections.find((s) => s.regionId === id)! };
};
const one = [{ id: 's1', wallIds: ['w1'] }];
const t = NOW - H;

describe('crewMap scoring', () => {
  it('a V2 and a V8 climber each with one at-band send add the same 100', () => {
    const { section } = build({ ascents: [send('lo', 'w1', 'BASE', 0, t), send('hi', 'w1', 'APEX', 0, t)], regions: one, side: { lo: 'crewA', hi: 'crewA' } });
    expect(section('s1').standings[0]).toMatchObject({ side: 'crewA', raw: 200 });
  });

  it('a repeat scores 30% of its first value toward the crew map only', () => {
    const { section, layers } = build({ ascents: [send('u', 'w1', 'CORE', 0, t - H), send('u', 'w1', 'CORE', 0, t, { isRepeat: true })], regions: one, side: { u: 'crewA' } });
    expect(section('s1').standings[0]!.repeat).toBeCloseTo(30);
    expect(layers.get('w1:CORE')!.standings[0]!.live).toBe(100);
  });

  it('repeat taper per wall per gym-day: 100, 100, 70, 50, 35, 35%', () => {
    const repeats = [0, 1, 2, 3, 4, 5].map((k) => send('u', 'w1', 'CORE', 0, t + k * 1000, { isRepeat: true }));
    const { section } = build({ ascents: [send('u', 'w1', 'CORE', 0, t - H), ...repeats], regions: one });
    expect(section('s1').standings[0]!.repeat).toBeCloseTo(30 * (1 + 1 + 0.7 + 0.5 + 0.35 + 0.35));
  });

  it('the taper restarts after local midnight in the gym time zone', () => {
    // Chicago is UTC-6 here: local midnight of Nov 28 is 06:00Z. All four repeats fall on UTC Nov 28.
    const at = (h: number, mi: number) => Date.UTC(2026, 10, 28, h, mi);
    const repeats = [at(4, 30), at(5, 30), at(6, 30), at(7, 30)].map((when) => send('u', 'w1', 'CORE', 0, when, { isRepeat: true }));
    const ascents = [send('u', 'w1', 'CORE', 0, at(3, 0)), ...repeats];
    const now = at(9, 0);
    const chicago = build({ ascents, regions: one, now, timeZone: 'America/Chicago' });
    expect(chicago.section('s1').standings[0]!.repeat).toBeCloseTo(30 * (1 + 1 + 1 + 1));
    const utc = build({ ascents, regions: one, now, timeZone: 'UTC' });
    expect(utc.section('s1').standings[0]!.repeat).toBeCloseTo(30 * (1 + 1 + 0.7 + 0.5));
  });

  it('a repeat is scaled by the fade multiplier on that wall and tier, for a gym that sets a fade', () => {
    // the repeat 6 days ago is the last activity, so the wall's fade has been running for ~2 days
    const first = NOW - 10 * 24 * H;
    const rep = NOW - 6 * 24 * H;
    const { section, layers } = build({ ascents: [send('u', 'w1', 'CORE', 0, first), send('u', 'w1', 'CORE', 0, rep, { isRepeat: true })], regions: one, cfg: { ...cfg, fadePerDay: 0.1 } });
    const m = layers.get('w1:CORE')!.standings[0]!.multiplier;
    expect(m).toBeLessThan(1);
    expect(section('s1').standings[0]!.repeat).toBeCloseTo(30 * m);
  });
});

describe('crewMap holding', () => {
  const regions3 = [{ id: 's1', wallIds: ['w1'] }, { id: 's2', wallIds: ['w2'] }, { id: 's3', wallIds: ['w3'] }];
  const sends = (user: string, wall: string, n: number) => Array.from({ length: n }, (_, i) => send(user, wall, 'CORE', i, t));

  it('holding more costs more: raw / sections held', () => {
    const ascents = [...sends('big', 'w1', 9), ...sends('big', 'w2', 8), ...sends('big', 'w3', 3), ...sends('small', 'w3', 2), send('small', 'w3', 'CORE', 0, t, { climbTier: 'BASE' }), send('small', 'w3', 'CORE', 1, t, { climbTier: 'BASE' })];
    const { map } = build({ ascents, regions: regions3, side: { big: 'crewBig', small: 'crewSmall' } });
    const s3 = map.sections.find((s) => s.regionId === 's3')!;
    expect(s3.holder).toBe('crewSmall');
    expect(s3.standings.map((x) => [x.side, x.raw, x.adjusted])).toEqual([['crewSmall', 250, 250], ['crewBig', 300, 100]]);
    expect(map.sections.find((s) => s.regionId === 's1')!.holder).toBe('crewBig');
    expect(s3.standings[0]!.held).toBe(1);
    expect(s3.standings[1]!.held).toBe(2);
    expect(map.sections.find((s) => s.regionId === 's2')!.standings[0]).toMatchObject({ side: 'crewBig', adjusted: 400 });
    expect(map.gym.counts).toEqual({ crewBig: 2, crewSmall: 1 });
    expect(map.gym.holder).toBe('crewBig');
  });

  it('a big crew does not sweep the gym on headcount (11-23 simulation)', () => {
    // 6 sections x 4 walls; a crew of 8 and two crews of 3, every climber 2 at-band sends, spread round-robin
    const regions = Array.from({ length: 6 }, (_, s) => ({ id: `s${s}`, wallIds: [0, 1, 2, 3].map((w) => `s${s}w${w}`) }));
    const side: Record<string, string> = {};
    const ascents: Ascent[] = [];
    const crews: Array<[string, number]> = [['big', 8], ['b', 3], ['c', 3]];
    let rr = 0;
    for (const [crew, size] of crews) {
      for (let k = 0; k < size; k++) {
        const user = `${crew}${k}`;
        side[user] = crew;
        for (let j = 0; j < 2; j++, rr++) ascents.push(send(user, `s${rr % 6}w${Math.floor(rr / 6) % 4}`, 'CORE', Math.floor(rr / 24) * 4 + (rr % 4), t));
      }
    }
    const { map } = build({ ascents, regions, side });
    expect(map.gym.counts.big).toBe(3); // trimmed, not a sweep and not inverted
    expect(Object.values(map.gym.counts).reduce((a, b) => a + b, 0)).toBe(map.sections.filter((x) => x.holder !== null).length);
    for (const sec of map.sections) {
      const h = sec.standings[0]!;
      expect(h.adjusted * h.held).toBeCloseTo(h.raw, 9);
    }
  });

  it('a tie on adjusted keeps the previous holder', () => {
    const ascents = [send('a', 'w1', 'CORE', 0, t - 5 * H), send('b', 'w1', 'CORE', 1, t)];
    const { args } = build({ ascents, regions: one, side: { a: 'crewA', b: 'crewB' } });
    expect(crewMap(args).sections[0]!.holder).toBe('crewA'); // earliest reachedAt
    expect(crewMap({ ...args, prev: new Map([['crew:s1', 'crewB']]) }).sections[0]!.holder).toBe('crewB');
  });

  it('the same input twice gives the same holders (no flip-flop without prev)', () => {
    const ascents = [send('a', 'w1', 'CORE', 0, t), send('b', 'w1', 'CORE', 1, t)];
    const { args } = build({ ascents, regions: one, side: { a: 'crewA', b: 'crewB' } });
    expect(crewMap(args)).toEqual(crewMap(args));
  });

  it('a section with no scoring sends is open and adds nothing to n', () => {
    const { map } = build({ ascents: [send('a', 'w1', 'CORE', 0, t)], regions: [...one, { id: 's2', wallIds: ['w2'] }], side: { a: 'crewA' } });
    const open = map.sections.find((s) => s.regionId === 's2')!;
    expect(open).toMatchObject({ holder: null, contested: false, challenger: null, standings: [], contributions: [] });
    expect(map.sections[0]!.standings[0]).toMatchObject({ adjusted: 100, held: 1 });
  });

  it('a wall with no region is ignored on the crew map', () => {
    const wallList: Wall[] = [{ id: 'w1', regionId: 's1' }, { id: 'wx', regionId: null }];
    const ascents = [send('a', 'w1', 'CORE', 0, t), send('a', 'wx', 'CORE', 0, t), send('a', 'wx', 'CORE', 0, t, { isRepeat: true })];
    let out!: ReturnType<typeof build>;
    expect(() => (out = build({ ascents, regions: one, wallList }))).not.toThrow();
    expect(out.map.sections).toHaveLength(1);
    expect(out.section('s1').standings[0]).toMatchObject({ raw: 100, repeat: 0 });
  });

  it('a crewless climber is a side of one', () => {
    const { section } = build({ ascents: [send('solo-user-id', 'w1', 'CORE', 0, t)], regions: one });
    expect(section('s1').holder).toBe('solo-user-id');
  });

  it('reports contributions per climber, live plus repeat', () => {
    const { section } = build({ ascents: [send('a', 'w1', 'CORE', 0, t - H), send('a', 'w1', 'CORE', 0, t, { isRepeat: true }), send('b', 'w1', 'CORE', 1, t)], regions: one, side: { a: 'X', b: 'X' } });
    expect(section('s1').contributions).toEqual([{ userId: 'a', side: 'X', points: 130 }, { userId: 'b', side: 'X', points: 100 }]);
  });
});

describe('crewMap contested', () => {
  const rival = (at: number, extra: Ascent[] = []) => [
    send('a', 'w1', 'CORE', 0, t), send('a', 'w1', 'CORE', 1, t), send('a', 'w1', 'CORE', 2, t),
    send('b', 'w1', 'CORE', 3, at), send('b', 'w1', 'CORE', 4, at), send('b', 'w1', 'CORE', 0, at, { climbTier: 'BASE' }), send('b', 'w1', 'CORE', 1, at, { climbTier: 'BASE' }), ...extra,
  ];
  const side = { a: 'crewA', b: 'crewB' };

  it('contested section: runner-up within 100 adjusted and sent there in 48h', () => {
    expect(build({ ascents: rival(t), regions: one, side }).section('s1')).toMatchObject({ contested: true, challenger: 'crewB', holder: 'crewA' });
  });

  it('is not contested when the runner-up has been quiet for over 48h', () => {
    const s = build({ ascents: rival(NOW - 60 * H), regions: one, side }).section('s1');
    expect(s).toMatchObject({ holder: 'crewA', contested: false, challenger: null });
  });

  it('is not contested when the runner-up is more than 100 behind', () => {
    const ascents = [...[0, 1, 2, 3, 4].map((i) => send('a', 'w1', 'CORE', i, t)), send('b', 'w1', 'CORE', 9, t)];
    expect(build({ ascents, regions: one, side }).section('s1').contested).toBe(false);
  });

  it('a repeat keeps a section contested (activity), unlike a wall', () => {
    const old = NOW - 90 * H;
    const ascents = [
      send('a', 'w1', 'CORE', 0, t), send('a', 'w1', 'CORE', 1, t), send('a', 'w1', 'CORE', 2, t),
      send('b', 'w1', 'CORE', 3, old), send('b', 'w1', 'CORE', 4, old), send('b', 'w1', 'CORE', 3, t, { isRepeat: true }),
    ];
    const r = build({ ascents, regions: one, side });
    expect(r.section('s1').contested).toBe(true);
    expect(r.layers.get('w1:CORE')!.contested).toBe(false);
  });
});

describe('crewMap gym title', () => {
  const regions = [{ id: 's1', wallIds: ['w1'] }, { id: 's2', wallIds: ['w2'] }];
  const side = { a: 'crewA', b: 'crewB' };

  it('gym title: most sections; a tie keeps last recompute\'s holder', () => {
    const ascents = [send('a', 'w1', 'CORE', 0, t - 2 * H), send('b', 'w2', 'CORE', 0, t)];
    const { args } = build({ ascents, regions, side });
    expect(crewMap(args).gym).toMatchObject({ holder: 'crewA', counts: { crewA: 1, crewB: 1 }, endsAt: MONTH_END });
    expect(crewMap({ ...args, prev: new Map([['crewgym:2026-11', 'crewB']]) }).gym.holder).toBe('crewB');
  });

  it('crewA with two sections holds the gym', () => {
    const { map } = build({ ascents: [send('a', 'w1', 'CORE', 0, t), send('a', 'w2', 'CORE', 0, t)], regions, side });
    expect(map.gym).toMatchObject({ holder: 'crewA', counts: { crewA: 2 } });
  });
});

describe('allocateSections', () => {
  const regions3 = [{ id: 's1', wallIds: ['w1'] }, { id: 's2', wallIds: ['w2'] }, { id: 's3', wallIds: ['w3'] }];
  const many = (user: string, wall: string, n: number) => Array.from({ length: n }, (_, i) => send(user, wall, 'CORE', i, t));
  const bigRegions = Array.from({ length: 6 }, (_, s) => ({ id: `s${s}`, wallIds: [0, 1, 2, 3].map((w) => `s${s}w${w}`) }));
  const bigSetup = () => {
    const side: Record<string, string> = {};
    const ascents: Ascent[] = [];
    let rr = 0;
    for (const [crew, size] of [['big', 8], ['b', 3], ['c', 3]] as Array<[string, number]>) {
      for (let k = 0; k < size; k++) {
        side[`${crew}${k}`] = crew;
        for (let j = 0; j < 2; j++, rr++) ascents.push(send(`${crew}${k}`, `s${rr % 6}w${Math.floor(rr / 6) % 4}`, 'CORE', Math.floor(rr / 24) * 4 + (rr % 4), t));
      }
    }
    return { ascents, regions: bigRegions, side };
  };
  const fixtures: Record<string, Setup> = {
    'holding more costs more': {
      ascents: [...many('big', 'w1', 9), ...many('big', 'w2', 8), ...many('big', 'w3', 3), ...many('small', 'w3', 2), send('small', 'w3', 'CORE', 0, t, { climbTier: 'BASE' }), send('small', 'w3', 'CORE', 1, t, { climbTier: 'BASE' })],
      regions: regions3,
      side: { big: 'crewBig', small: 'crewSmall' },
    },
    'big crew 11-23 simulation': bigSetup(),
    'tie keeps prev': { ascents: [send('a', 'w1', 'CORE', 0, t - 5 * H), send('b', 'w1', 'CORE', 1, t)], regions: one, side: { a: 'crewA', b: 'crewB' }, prev: new Map([['crew:s1', 'crewB']]) },
    'tie with no prev, earliest reachedAt': { ascents: [send('a', 'w1', 'CORE', 0, t - 5 * H), send('b', 'w1', 'CORE', 1, t)], regions: one, side: { a: 'crewA', b: 'crewB' } },
    'open section': { ascents: [send('a', 'w1', 'CORE', 0, t)], regions: [...one, { id: 's2', wallIds: ['w2'] }], side: { a: 'crewA' } },
  };

  for (const [name, setup] of Object.entries(fixtures)) {
    it(`matches crewMap holders on fixture: ${name}`, () => {
      const { map, args } = build(setup);
      const prevSide = (id: string, raw: Map<string, number>) => {
        const p = args.prev.get(`crew:${id}`);
        return p === undefined ? undefined : raw.has(p) ? p : args.sideOf(p);
      };
      const sections = map.sections.map((sec) => {
        const raw = new Map(sec.standings.map((x) => [x.side, x.raw]));
        return { id: sec.regionId, raw, prevHolder: prevSide(sec.regionId, raw) };
      });
      const reachedAt = (sectionId: string, side: string) => {
        const wallIds = args.regions.find((r) => r.id === sectionId)!.wallIds;
        return Math.min(Infinity, ...[...args.layers.values()].filter((l) => wallIds.includes(l.unit)).flatMap((l) => l.standings.filter((st) => args.sideOf(st.userId) === side).map((st) => st.reachedAt)));
      };
      const { holderOf, held } = allocateSections(sections, reachedAt);
      for (const sec of map.sections) expect(holderOf.get(sec.regionId) ?? null).toBe(sec.holder);
      expect(Object.fromEntries(held)).toEqual(map.gym.counts);
    });
  }

  it('one at a time: 8 vs 3 vs 3 at even output gives the big crew 4 of 6', () => {
    const even = bigRegions.map((r) => ({ id: r.id, raw: new Map([['big', 800], ['b', 300], ['c', 300]]) }));
    expect(allocateSections(even).held.get('big')).toBe(4);
  });

  it('a tie keeps prevHolder', () => {
    const raw = new Map([['a', 100], ['b', 100]]);
    expect(allocateSections([{ id: 's1', raw, prevHolder: 'b' }]).holderOf.get('s1')).toBe('b');
    expect(allocateSections([{ id: 's1', raw }]).holderOf.get('s1')).toBe('a'); // no prev, no tieBreak: by id
  });

  it('only held sections have a holderOf entry', () => {
    const { holderOf } = allocateSections([{ id: 's1', raw: new Map([['a', 5]]) }, { id: 's2', raw: new Map() }]);
    expect([...holderOf]).toEqual([['s1', 'a']]);
  });
});

describe('takeSection', () => {
  const sec = (id: string, raw: Record<string, number>, prevHolder?: string) => ({ id, raw: new Map(Object.entries(raw)), prevHolder });

  it('one send takes a section 50 behind', () => {
    expect(takeSection([sec('S', { A: 300, B: 250 })], 'S', 'B', 100)).toEqual({ sends: 1, loses: [], gains: [] });
  });

  it('a tie is not a take', () => {
    expect(takeSection([sec('S', { A: 300, B: 200 }, 'A')], 'S', 'B', 100)?.sends).toBe(2);
  });

  it('taking one costs another', () => {
    const sections = [sec('S', { A: 300, B: 250 }), sec('P', { B: 200, C: 150 })];
    expect(takeSection(sections, 'S', 'B', 100)).toEqual({ sends: 1, loses: [{ section: 'P', to: 'C' }], gains: [] });
  });

  it('from zero: a side with no points in the section', () => {
    expect(takeSection([sec('S', { A: 250 })], 'S', 'B', 100).sends).toBe(3);
  });

  it('past the cap', () => {
    expect(takeSection([sec('S', { A: 900, B: 0 })], 'S', 'B', 100)).toEqual({ sends: null, loses: [], gains: [] });
  });

  it('the holder asking is 0 sends', () => {
    expect(takeSection([sec('S', { A: 300, B: 250 })], 'S', 'A', 100)).toEqual({ sends: 0, loses: [], gains: [] });
  });

  it('does not mutate the input', () => {
    const sections = [sec('S', { A: 300, B: 250 })];
    takeSection(sections, 'S', 'B', 100);
    expect(sections[0].raw.get('B')).toBe(250);
  });
});
