import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, pickBounties, drawMystery, fullOrShare } from '../src/index';
import type { Tier } from '../src/index';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 25, 12);
const WEEK = Date.UTC(2026, 10, 23);
const OLD = NOW - 5 * DAY;
const TIER_LIST: Tier[] = ['BASE', 'CORE', 'PRIME', 'APEX'];

type Args = Parameters<typeof pickBounties>[0];

function fullGym(weekStart = WEEK): Args {
  const walls: Args['walls'] = [];
  const climbs: Args['climbs'] = [];
  const layers: Args['layers'] = [];
  for (const tier of TIER_LIST) {
    for (let w = 0; w < 6; w++) {
      const wallId = `${tier}-w${w}`;
      walls.push({ id: wallId, fresh: false });
      layers.push({ wallId, holder: null, top: 0, second: 0 });
      for (let c = 0; c < 2; c++) {
        climbs.push({ id: `${wallId}-c${c}`, wallId, tier, setStartedAt: OLD, sends: 3, styles: [] });
      }
    }
  }
  return { gymId: 'sst', weekStart, now: NOW, cfg, walls, climbs, layers, lastWeekSends: [] };
}

describe('pickBounties', () => {
  it('is deterministic and changes with the week', () => {
    expect(pickBounties(fullGym())).toEqual(pickBounties(fullGym()));
    expect(pickBounties(fullGym(WEEK + 7 * DAY))).not.toEqual(pickBounties(fullGym()));
  });

  it('gives each band 2 hold, 2 climb (1 sealed) with the fixed rewards and ids', () => {
    const picks = pickBounties(fullGym());
    expect(picks).toHaveLength(16);
    for (const tier of TIER_LIST) {
      const band = picks.filter((p) => p.tier === tier);
      expect(band.map((p) => p.slot).sort()).toEqual(['c1', 'c2', 'h1', 'h2']);
      for (const p of band) expect(p.id).toBe(`sst:${WEEK}:${tier}:${p.slot}`);
      const holds = band.filter((p) => p.kind === 'hold');
      expect(holds.every((p) => p.rewardXp === 40 && !p.sealed && p.climbId === null)).toBe(true);
      const climbs = band.filter((p) => p.kind === 'climb');
      expect(climbs.filter((p) => p.sealed)).toHaveLength(1);
      for (const p of climbs) {
        expect(p.climbId).not.toBeNull();
        expect(p.shareXp).toBe(10);
        if (p.sealed) expect([25, 50, 100, 150]).toContain(p.rewardXp);
        else expect(p.rewardXp).toBe(50);
      }
    }
  });

  it('prefers a contested held wall over the busiest wall, and never picks fresh walls', () => {
    const a = fullGym();
    const tier: Tier = 'CORE';
    const target = `${tier}-w3`;
    a.layers = a.layers.map((l) => (l.wallId === target ? { ...l, holder: 'ana', top: 100, second: 60 } : l));
    a.lastWeekSends = [{ wallId: `${tier}-w0`, tier, sends: 99 }];
    a.walls = a.walls.map((w) => (w.id === `${tier}-w1` ? { ...w, fresh: true } : w));
    a.lastWeekSends.push({ wallId: `${tier}-w1`, tier, sends: 500 });
    const holds = pickBounties(a).filter((p) => p.tier === tier && p.kind === 'hold');
    expect(holds[0]!.wallId).toBe(target);
    expect(holds[1]!.wallId).toBe(`${tier}-w0`);
    expect(holds.some((p) => p.wallId === `${tier}-w1`)).toBe(false);
  });

  it('picks the least-sent climbs, set at least 3 days ago, on different walls', () => {
    const a = fullGym();
    const tier: Tier = 'PRIME';
    a.climbs = a.climbs.map((c) => {
      if (c.id === `${tier}-w0-c0`) return { ...c, sends: 0 };
      if (c.id === `${tier}-w0-c1`) return { ...c, sends: 1 };
      if (c.id === `${tier}-w2-c0`) return { ...c, sends: 2 };
      if (c.id === `${tier}-w4-c0`) return { ...c, sends: 0, setStartedAt: NOW - 2 * DAY };
      return c;
    });
    const climbs = pickBounties(a).filter((p) => p.tier === tier && p.kind === 'climb');
    expect(climbs.map((p) => p.climbId)).toEqual([`${tier}-w0-c0`, `${tier}-w2-c0`]);
    expect(new Set(climbs.map((p) => p.wallId)).size).toBe(2);
  });

  it('prefers a second climb with different locked styles when it can', () => {
    const a = fullGym();
    const tier: Tier = 'BASE';
    a.climbs = a.climbs.map((c) => {
      if (c.id === `${tier}-w0-c0`) return { ...c, sends: 0, styles: ['SLAB'] };
      if (c.id === `${tier}-w1-c0`) return { ...c, sends: 1, styles: ['SLAB'] };
      if (c.id === `${tier}-w2-c0`) return { ...c, sends: 2, styles: ['CRIMP'] };
      return c;
    });
    const climbs = pickBounties(a).filter((p) => p.tier === tier && p.kind === 'climb');
    expect(climbs.map((p) => p.climbId)).toEqual([`${tier}-w0-c0`, `${tier}-w2-c0`]);
  });

  it('with 1 wall and 2 climbs on it gives 1 hold and 2 climb bounties (one sealed, one open), borrowing nothing', () => {
    const a: Args = {
      gymId: 'sst', weekStart: WEEK, now: NOW, cfg,
      walls: [{ id: 'w', fresh: false }],
      layers: [{ wallId: 'w', holder: null, top: 0, second: 0 }],
      climbs: [
        { id: 'c0', wallId: 'w', tier: 'CORE', setStartedAt: OLD, sends: 0, styles: [] },
        { id: 'c1', wallId: 'w', tier: 'CORE', setStartedAt: OLD, sends: 0, styles: [] },
      ],
      lastWeekSends: [],
    };
    const picks = pickBounties(a);
    expect(picks.map((p) => `${p.tier}:${p.kind}`).sort()).toEqual(['CORE:climb', 'CORE:climb', 'CORE:hold']);
    const climbs = picks.filter((p) => p.kind === 'climb');
    expect(climbs.filter((p) => p.sealed)).toHaveLength(1);
    expect(climbs.filter((p) => !p.sealed)).toHaveLength(1);
    expect(new Set(climbs.map((p) => p.climbId))).toEqual(new Set(['c0', 'c1']));
  });

  it('a wall with climbs in two bands is a hold wall once a week: the earlier band takes it', () => {
    const a: Args = {
      gymId: 'sst', weekStart: WEEK, now: NOW, cfg,
      walls: [{ id: 'w', fresh: false }],
      layers: [{ wallId: 'w', holder: 'u', top: 100, second: 0 }],
      climbs: [
        { id: 'c0', wallId: 'w', tier: 'BASE', setStartedAt: OLD, sends: 0, styles: [] },
        { id: 'c1', wallId: 'w', tier: 'PRIME', setStartedAt: OLD, sends: 0, styles: [] },
      ],
      lastWeekSends: [],
    };
    const holds = pickBounties(a).filter((p) => p.kind === 'hold');
    expect(holds.map((p) => `${p.tier}:${p.wallId}`)).toEqual(['BASE:w']);
  });

  it('a later band picks its next wall when its best one is already an earlier band\'s hold wall', () => {
    const wall = (id: string, contested: boolean) => ({ wallId: id, holder: 'u', top: 100, second: contested ? 90 : 0 });
    const climb = (id: string, wallId: string, tier: Tier) => ({ id, wallId, tier, setStartedAt: OLD, sends: 0, styles: [] });
    const a: Args = {
      gymId: 'sst', weekStart: WEEK, now: NOW, cfg,
      walls: ['shared', 'b1', 'c1', 'c2'].map((id) => ({ id, fresh: false })),
      // `shared` is contested, so it ranks first in both bands it has climbs in.
      layers: [wall('shared', true), wall('b1', false), wall('c1', false), wall('c2', false)],
      climbs: [climb('s0', 'shared', 'BASE'), climb('s1', 'shared', 'CORE'), climb('b', 'b1', 'BASE'), climb('x', 'c1', 'CORE'), climb('y', 'c2', 'CORE')],
      lastWeekSends: [],
    };
    const holds = pickBounties(a).filter((p) => p.kind === 'hold');
    expect(holds.filter((p) => p.wallId === 'shared').map((p) => p.tier)).toEqual(['BASE']);
    expect(holds.filter((p) => p.tier === 'CORE').map((p) => p.wallId).sort()).toEqual(['c1', 'c2']);
    expect(new Set(holds.map((p) => p.wallId)).size).toBe(holds.length);
  });

  it('returns nothing for an empty gym', () => {
    expect(pickBounties({ ...fullGym(), walls: [], climbs: [], layers: [] })).toEqual([]);
  });
});

describe('drawMystery', () => {
  const draw = cfg.bounties.mysteryDraw;
  it('walks the cumulative weights', () => {
    expect(drawMystery(() => 0.39, draw)).toBe(25);
    expect(drawMystery(() => 0.74, draw)).toBe(50);
    expect(drawMystery(() => 0.94, draw)).toBe(100);
    expect(drawMystery(() => 0.99, draw)).toBe(150);
  });
});

describe('fullOrShare', () => {
  it('gives the full reward under the cap and when untaken', () => expect(fullOrShare(0, false, cfg)).toBe('full'));
  it('gives the share at the weekly cap', () => expect(fullOrShare(2, false, cfg)).toBe('share'));
  it('gives the share when the full reward is taken', () => expect(fullOrShare(0, true, cfg)).toBe('share'));
});
