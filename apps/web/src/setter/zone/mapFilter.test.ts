// The map page's filter (Plastic's GymMapFilterModal) and the map ⋮'s strip list: pure pieces from zoneList.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetterFloor } from '@vekt/shared';
import {
  NO_MAP_FILTER,
  chunked,
  coveredWalls,
  mapFilterCount,
  mapFilterLabel,
  narrowFloor,
  passesMapFilter,
  readMapFilter,
  stripTargets,
  writeMapFilter,
  type MapClimb,
  type MapContext,
  type MapFilter,
} from './zoneList';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 9, 12).getTime();
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 10).getTime();

// w1 and w2 are boulder walls on an 8-week rotation; r1 is a rope wall.
const ctx: MapContext = {
  kindOf: (wallId) => (wallId === 'r1' ? 'rope' : 'boulder'),
  ageToneOf: (_wallId, ageDays) => (ageDays >= 56 ? 'red' : ageDays >= 28 ? 'orange' : 'none'),
  now: NOW,
};
const climb = (o: Partial<MapClimb> = {}): MapClimb => ({ wallId: 'w1', grade: 3, colorId: 'y', dateSet: NOW - 2 * DAY, setterIds: [], tags: [], gem: false, benchmark: false, ...o });
const on = (o: Partial<MapFilter>): MapFilter => ({ ...NO_MAP_FILTER, ...o });
const passes = (c: MapClimb, o: Partial<MapFilter>) => passesMapFilter(c, on(o), ctx);

describe('the map filter', () => {
  it('lets everything through when nothing is picked', () => {
    expect(passes(climb({ grade: null, dateSet: null }), {})).toBe(true);
    expect(mapFilterLabel(NO_MAP_FILTER)).toBe('Filter not set');
  });

  it('grade range is inclusive, by the wall kind, and drops climbs with no grade', () => {
    const f = { boulderGrades: [2, 4] as [number, number] };
    expect(passes(climb({ grade: 2 }), f)).toBe(true);
    expect(passes(climb({ grade: 4 }), f)).toBe(true);
    expect(passes(climb({ grade: 5 }), f)).toBe(false);
    expect(passes(climb({ grade: null }), f)).toBe(false);
    // a boulder range leaves rope climbs alone, and the other way round
    expect(passes(climb({ wallId: 'r1', grade: 12 }), f)).toBe(true);
    expect(passes(climb({ wallId: 'r1', grade: 12 }), { ropeGrades: [3, 6] })).toBe(false);
    expect(passes(climb({ grade: 12 }), { ropeGrades: [3, 6] })).toBe(true);
  });

  it('date set is a range of whole days, either end open', () => {
    const c = climb({ dateSet: day(2026, 12, 1) });
    expect(passes(c, { setFrom: '2026-12-01', setTo: '2026-12-01' })).toBe(true);
    expect(passes(c, { setFrom: '2026-12-02' })).toBe(false);
    expect(passes(c, { setTo: '2026-11-30' })).toBe(false);
    expect(passes(climb({ dateSet: null }), { setFrom: '2026-12-01' })).toBe(false);
  });

  it("age is each climb's own, against its wall's rotation; past it is also over half", () => {
    const fresh = climb({ dateSet: NOW - 3 * DAY });
    const half = climb({ dateSet: NOW - 30 * DAY });
    const past = climb({ dateSet: NOW - 60 * DAY });
    expect([fresh, half, past].map((c) => passes(c, { ages: ['half'] }))).toEqual([false, true, true]);
    expect([fresh, half, past].map((c) => passes(c, { ages: ['past'] }))).toEqual([false, false, true]);
  });

  it('walls and setters match any pick; tags must all be on the climb', () => {
    expect(passes(climb({ wallId: 'w2' }), { wallIds: ['w1', 'w2'] })).toBe(true);
    expect(passes(climb({ wallId: 'w2' }), { wallIds: ['w1'] })).toBe(false);
    expect(passes(climb({ setterIds: ['a', 'b'] }), { setterIds: ['b', 'c'] })).toBe(true);
    expect(passes(climb({ setterIds: [] }), { setterIds: ['b'] })).toBe(false);
    expect(passes(climb({ tags: ['holds-crimp', 'dyno'] }), { tags: ['holds-crimp', 'dyno'] })).toBe(true);
    expect(passes(climb({ tags: ['holds-crimp'] }), { tags: ['holds-crimp', 'dyno'] })).toBe(false);
  });

  it('colours match any pick, hide a climb with no colour, and show all when none is picked', () => {
    expect(passes(climb({ colorId: 'y' }), { colorIds: ['y', 'p'] })).toBe(true);
    expect(passes(climb({ colorId: 'g' }), { colorIds: ['y', 'p'] })).toBe(false);
    expect(passes(climb({ colorId: null }), { colorIds: ['y'] })).toBe(false);
    expect(passes(climb({ colorId: null }), { colorIds: [] })).toBe(true);
  });

  it('gem and benchmark keep only those climbs', () => {
    expect(passes(climb({ gem: true }), { gem: true })).toBe(true);
    expect(passes(climb(), { gem: true })).toBe(false);
    expect(passes(climb({ benchmark: true }), { benchmark: true })).toBe(true);
    expect(passes(climb({ gem: true }), { benchmark: true })).toBe(false);
  });

  it('counts each pick, and a range or switch as one', () => {
    const f = on({ boulderGrades: [1, 3], setFrom: '2026-12-01', setTo: '2026-12-05', wallIds: ['w1', 'w2'], tags: ['dyno'], gem: true });
    expect(mapFilterCount(f)).toBe(6);
    expect(mapFilterLabel(f)).toBe('6 filters on');
    expect(mapFilterCount(on({ colorIds: ['y', 'p'] }))).toBe(2);
    expect(mapFilterLabel(on({ colorIds: ['y', 'p'] }))).toBe('2 filters on');
    expect(mapFilterLabel(on({ gem: true }))).toBe('1 filter on');
  });
});

const fc = (id: string, o: Partial<SetterFloor['walls'][number]['climbs'][number]> = {}) => ({ id, colorId: 'y', grade: 3, pin: null, ...o });
const wall = (id: string, climbs: SetterFloor['walls'][number]['climbs'], setDate: number | null = NOW - 2 * DAY): SetterFloor['walls'][number] => ({
  id, name: id, polyline: [], zone: null, labelAt: [0, 0], parts: null, setDate, pending: false, climbs,
});
const floor: SetterFloor = {
  floorLines: [],
  pads: [],
  walls: [
    wall('w1', [fc('a', { colorId: 'y', gem: true, tags: ['dyno'] }), fc('b', { colorId: 'p', grade: 6 }), fc('c', { colorId: 'y', grade: 1 })]),
    // no date on the climbs: the wall's set date stands in, as Plastic's cards show it
    wall('w2', [fc('d', { colorId: 'y' }), fc('e', { colorId: 'p', tags: ['dyno', 'holds-crimp'] })], NOW - 40 * DAY),
    wall('w3', [], null),
  ],
};
const idsOf = (f: SetterFloor) => Object.fromEntries(f.walls.map((w) => [w.id, w.climbs.map((c) => c.id)]));

describe('narrowing the floor for the map', () => {
  it('a colour pick keeps only those colours, and an unknown colour keeps nothing', () => {
    expect(idsOf(narrowFloor(floor, on({ colorIds: ['p'] }), ctx))).toEqual({ w1: ['b'], w2: ['e'], w3: [] });
    expect(idsOf(narrowFloor(floor, on({ colorIds: ['gone'] }), ctx))).toEqual({ w1: [], w2: [], w3: [] });
  });
  it('keeps every wall drawn and narrows only their climbs', () => {
    expect(idsOf(narrowFloor(floor, on({ boulderGrades: [3, 6] }), ctx))).toEqual({ w1: ['a', 'b'], w2: ['d', 'e'], w3: [] });
    expect(idsOf(narrowFloor(floor, on({ gem: true }), ctx))).toEqual({ w1: ['a'], w2: [], w3: [] });
  });
  it("reads a climb with no date as its wall's set date", () => {
    expect(idsOf(narrowFloor(floor, on({ ages: ['half'] }), ctx))).toEqual({ w1: [], w2: ['d', 'e'], w3: [] });
  });
  it('treats a floor from before these fields as no setters, tags or marks', () => {
    expect(idsOf(narrowFloor(floor, on({ setterIds: ['x'] }), ctx))).toEqual({ w1: [], w2: [], w3: [] });
  });
  it('the walls the filter covers are those with a climb left, and none while the filter is off', () => {
    expect(coveredWalls(narrowFloor(floor, on({ tags: ['dyno'] }), ctx), on({ tags: ['dyno'] }))).toEqual(new Set(['w1', 'w2']));
    expect(coveredWalls(floor, on({ wallIds: ['w3'] }))).toEqual(new Set(['w3']));
    expect(coveredWalls(floor, NO_MAP_FILTER)).toBeUndefined();
  });
});

describe('strip from the map', () => {
  it('strips every climb of the picked colours on every wall while the filter is off', () => {
    expect(stripTargets(floor, undefined, 'colour', ['y'])).toEqual({ ids: ['a', 'c', 'd'], walls: 2 });
  });
  it("strips only on the walls the filter covers, every climb of the colour there", () => {
    expect(stripTargets(floor, new Set(['w2']), 'colour', ['y', 'p'])).toEqual({ ids: ['d', 'e'], walls: 1 });
    // gem covers w1 only; its non-gem yellow climb c goes too, since strip works on the wall
    const gem = on({ gem: true });
    expect(stripTargets(floor, coveredWalls(narrowFloor(floor, gem, ctx), gem), 'colour', ['y'])).toEqual({ ids: ['a', 'c'], walls: 1 });
  });
  it('a filter that covers no wall strips nothing, never the whole gym', () => {
    const none = on({ setterIds: ['nobody'] });
    expect(stripTargets(floor, coveredWalls(narrowFloor(floor, none, ctx), none), 'colour', ['y'])).toEqual({ ids: [], walls: 0 });
  });
  it('strips by tag when the climb has any picked tag', () => {
    expect(stripTargets(floor, undefined, 'tag', ['holds-crimp'])).toEqual({ ids: ['e'], walls: 1 });
    expect(stripTargets(floor, undefined, 'tag', ['dyno'])).toEqual({ ids: ['a', 'e'], walls: 2 });
  });
  it('picks nothing until something is picked', () => expect(stripTargets(floor, undefined, 'colour', [])).toEqual({ ids: [], walls: 0 }));
  it('sends the ids in calls of at most 100', () => {
    const ids = Array.from({ length: 230 }, (_, i) => String(i));
    expect(chunked(ids, 100).map((c) => c.length)).toEqual([100, 100, 30]);
    expect(chunked(ids, 100).flat()).toEqual(ids);
  });
});

describe('remembering the map filter', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  it('keeps it per gym until it is cleared', () => {
    const f = on({ wallIds: ['w1'], gem: true, boulderGrades: [1, 4] });
    writeMapFilter('sst', f);
    expect(readMapFilter('sst')).toEqual(f);
    expect(readMapFilter('memorial')).toEqual(NO_MAP_FILTER);
    writeMapFilter('sst', NO_MAP_FILTER);
    expect(readMapFilter('sst')).toEqual(NO_MAP_FILTER);
  });
  it('keeps the colours through a write and a read, an unknown id included', () => {
    writeMapFilter('sst', on({ colorIds: ['y', 'gone'] }));
    expect(readMapFilter('sst').colorIds).toEqual(['y', 'gone']);
  });
  it('reads a filter stored before colours existed as no colours', () => {
    sessionStorage.setItem('vekt.setter.mapFilter.sst', JSON.stringify({ ...NO_MAP_FILTER, colorIds: undefined, gem: true }));
    expect(readMapFilter('sst')).toEqual({ ...NO_MAP_FILTER, gem: true });
  });
  it('reads colours that are not a list of ids as no filter', () => {
    sessionStorage.setItem('vekt.setter.mapFilter.sst', JSON.stringify({ ...NO_MAP_FILTER, colorIds: 'y' }));
    expect(readMapFilter('sst')).toEqual(NO_MAP_FILTER);
  });
  it('reads a broken or old entry as no filter', () => {
    sessionStorage.setItem('vekt.setter.mapFilter.sst', '{"wallIds":"oops"}');
    expect(readMapFilter('sst')).toEqual(NO_MAP_FILTER);
  });
});
