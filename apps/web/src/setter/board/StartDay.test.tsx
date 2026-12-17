import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetterClimb, SetterColor, SetterDay, SetterFloor, SetterRopes } from '@vekt/shared';
import { NothingPlanned, pressStart, showsPicker, startDay, type Phase } from './StartDay';

const calls: { method: string; path: string; body: unknown }[] = [];
let fail: string | null = null;
vi.mock('../api', () => {
  class SetterError extends Error {
    constructor(readonly status: number, readonly code: string) {
      super(code);
    }
  }
  return {
    KEYS: { day: (s: string, d: string) => ['setter', 'day', s, d] },
    SetterError,
    call: vi.fn(async (method: string, path: string, body: unknown) => {
      calls.push({ method, path, body });
      if (fail && path.startsWith(fail)) throw new SetterError(409, 'refused');
      return {};
    }),
  };
});
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: unknown }) => <a href="/plan">{children as string}</a> }));
vi.mock('../SetterShell', () => ({ primary: 'primary' }));
vi.mock('../GymFloorMap', () => ({
  GymFloorMap: ({ focus, nameTag }: { focus: ReadonlySet<string>; nameTag: (id: string) => { node: unknown; line?: string } | null }) => (
    <div data-focus={[...focus].join(',')}>{['a', 'b', 'c', 'd'].map((id) => <span key={id}>{nameTag(id)?.node as string}{nameTag(id)?.line}</span>)}</div>
  ),
}));

const colour = (id: string, family: SetterColor['family'], sort: number): SetterColor => ({ id, name: id, hex: '#000', hex2: null, gradeStart: null, gradeEnd: null, sort, family });
const COLOURS = [colour('red', 'warm', 1), colour('blue', 'cool', 2), colour('purple', 'cool', 3), colour('black', 'neutral', 4)];
const live = (wallId: string, n: number): SetterClimb[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${wallId}-${i}`, setId: 's', wallId, colorId: 'red', grade: 3, status: 7, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
    gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: true, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null,
  }));
type DayWall = SetterDay['walls'][number];
const wall = (id: string, n: number, ageDays: number | null): DayWall => ({
  id, name: `Wall ${id}`, structure: 'Zones', wallOrder: id.charCodeAt(0), stretchSize: 4, targets: null, stretches: [], set: null, otherPending: null, live: live(id, n), ageDays, rotationWeeks: 6,
});
const TARGETS = { '0': 2, '1': 3, '2': 4, '3': 6, '4': 7, '5': 6, '6': 4, '7': 3, '8': 2 };
const day = (over: Partial<SetterDay> = {}): SetterDay => ({
  date: '2026-12-16', rev: 'r7', me: 'me', targets: TARGETS, maxGrade: 10, colors: COLOURS, clashes: [], names: {}, warnings: [],
  staff: ['x', 'y', 'z'].map((id) => ({ id, email: `${id}@t`, name: id, role: 'setter', joined: true })),
  walls: [wall('a', 12, 63), wall('b', 12, 56), wall('c', 10, 49), wall('d', 12, 7)],
  ...over,
});
/** A boulder on a plan for another day; `holder` has taken it. A null colour is a boulder added with no colour yet. */
const plannedClimb = (id: string, colorId: string | null, grade: number | null, holder: string | null): SetterClimb => ({
  ...live('a', 1)[0]!, id, colorId, grade, status: 1, live: false, setterIds: holder ? [holder] : [], claimedBy: holder, stretch: holder ? 0 : null, pos: holder ? 0 : null,
});
const FRI_18_DEC = Date.UTC(2026, 11, 18, 18);
const total = (d: { counts: Record<string, number> }[]) => d.reduce((n, x) => n + Object.values(x.counts).reduce((s, k) => s + k, 0), 0);
const ropes = { walls: [] } as unknown as SetterRopes;
const floor = { walls: [] } as unknown as SetterFloor;
const noRope = () => false;

beforeEach(() => {
  calls.length = 0;
  fail = null;
});

describe('startDay', () => {
  it('saves the plan before it strips', async () => {
    await startDay('sst', '2026-12-16', day(), ['a', 'b'], noRope);
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['PUT /gyms/sst/day/2026-12-16', 'POST /climbs/strip']);
    const put = calls[0]!.body as { walls: { wallId: string }[]; rev: string };
    expect(put.walls.map((w) => w.wallId).sort()).toEqual(['a', 'b']);
    expect(put.rev).toBe('r7');
  });

  it('strips only the picked walls live climbs, 100 to a request', async () => {
    await startDay('sst', '2026-12-16', day(), ['a', 'c'], noRope);
    const ids = calls.filter((c) => c.path === '/climbs/strip').flatMap((c) => (c.body as { ids: string[] }).ids);
    expect(ids).toHaveLength(22);
    expect(ids.every((id) => id.startsWith('a-') || id.startsWith('c-'))).toBe(true);
    const big = day({ walls: [wall('a', 250, 63)] });
    calls.length = 0;
    await startDay('sst', '2026-12-16', big, ['a'], noRope);
    expect(calls.filter((c) => c.path === '/climbs/strip').map((c) => (c.body as { ids: string[] }).ids.length)).toEqual([100, 100, 50]);
  });

  it('a failed strip leaves the saved plan and rejects', async () => {
    fail = '/climbs/strip';
    await expect(startDay('sst', '2026-12-16', day(), ['a'], noRope)).rejects.toThrow('refused');
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1);
  });

  it('a wall planned on another day keeps that plan, so a boulder someone already holds is never dropped', async () => {
    // Staging, 2026-12-16: the oldest wall had a reset planned for Dec 10 with a boulder Sam already held. Re-spreading it
    // from the curve dropped that boulder, the save was refused (slot_taken) and the tile only shook.
    const a = { ...wall('a', 12, 63), otherPending: { setDate: 0, climbs: [plannedClimb('p1', 'blue', 2, 'x'), plannedClimb('p2', 'blue', 2, null), plannedClimb('p3', 'purple', 7, null)] } };
    await startDay('sst', '2026-12-16', day({ walls: [a, wall('b', 12, 56)] }), ['a', 'b'], noRope);
    const put = calls[0]!.body as { walls: { wallId: string; distribution: { colorId: string; counts: Record<string, number> }[] }[] };
    const sent = (id: string) => put.walls.find((w) => w.wallId === id)!.distribution;
    expect([...sent('a')].sort((x, y) => x.colorId.localeCompare(y.colorId))).toEqual([
      { colorId: 'blue', counts: { '2': 2 } },
      { colorId: 'purple', counts: { '7': 1 } },
    ]);
    // A wall with no plan still fills from the curve, one climb for each live one.
    expect(sent('b').reduce((n, d) => n + Object.values(d.counts).reduce((s, k) => s + k, 0), 0)).toBe(12);
  });

  it('a plan with no coloured boulders, or none at all, fills from the curve: the wall is saved before it is stripped', async () => {
    // Review of 627ee611: such a plan counted as nothing, the wall was left out of the save, and the strip still took its
    // climbs, leaving it bare with its plan on the old date.
    for (const climbs of [[plannedClimb('u1', null, 3, 'x'), plannedClimb('u2', null, null, null)], []]) {
      calls.length = 0;
      const a = { ...wall('a', 12, 63), otherPending: { setDate: FRI_18_DEC, climbs } };
      await startDay('sst', '2026-12-16', day({ walls: [a, wall('b', 12, 56)] }), ['a', 'b'], noRope);
      const put = calls[0]!.body as { walls: { wallId: string; distribution: { colorId: string; counts: Record<string, number> }[] }[] };
      expect(put.walls.map((w) => w.wallId).sort()).toEqual(['a', 'b']);
      expect(total(put.walls.find((w) => w.wallId === 'a')!.distribution)).toBe(12);
      const stripped = calls.filter((c) => c.path === '/climbs/strip').flatMap((c) => (c.body as { ids: string[] }).ids);
      expect(stripped.filter((id) => id.startsWith('a-'))).toHaveLength(12);
    }
  });

  it('strips nothing when the plan is refused', async () => {
    fail = '/gyms';
    await expect(startDay('sst', '2026-12-16', day(), ['a'], noRope)).rejects.toThrow('refused');
    expect(calls.some((c) => c.path === '/climbs/strip')).toBe(false);
  });
});

describe('the empty day', () => {
  it('lights the suggested walls and the white tile reads the walls and climbs', () => {
    // A crew of 3 asks for 12 climbs: the oldest wall (12) covers it, so a alone is suggested; crew of 4 wants 16: a + b.
    const four = day({ staff: [...day().staff, { id: 'w', email: 'w@t', name: 'w', role: 'setter', joined: true }] });
    const html = renderToStaticMarkup(<NothingPlanned slug="sst" date="2026-12-16" today="2026-12-16" day={four} floor={floor} ropes={ropes} />);
    expect(html).toContain('data-focus="a,b"');
    expect(html).toContain('Start the day · 2 walls · 24 climbs');
    expect(html).toContain('9 wk');
    expect(html).toContain('8 wk');
    expect(html).not.toContain('disabled=');
  });

  it('a wall planned for another day: the tile counts that plan, and its name says the plan moves here', () => {
    const a = { ...wall('a', 12, 63), otherPending: { setDate: FRI_18_DEC, climbs: [plannedClimb('p1', 'blue', 2, null), plannedClimb('p2', 'blue', 4, null), plannedClimb('p3', 'red', 6, null)] } };
    const html = renderToStaticMarkup(<NothingPlanned slug="sst" date="2026-12-16" today="2026-12-16" day={day({ walls: [a, wall('b', 12, 56)] })} floor={floor} ropes={ropes} />);
    expect(html).toContain('data-focus="a"');
    expect(html).toContain('Start the day · 1 wall · 3 climbs');
    expect(html).toContain('Planned for Fri 18 Dec: starting moves it here');
    expect(html).toContain('8 wk'); // b has no plan: its age as before
  });

  it('with no curve, shows the Plan this day link and no Start tile', () => {
    const html = renderToStaticMarkup(<NothingPlanned slug="sst" date="2026-12-16" today="2026-12-16" day={day({ targets: null })} floor={floor} ropes={ropes} />);
    expect(html).toContain('Plan this day');
    expect(html).not.toContain('Start the day');
  });

  it('on any date but the gym’s today, shows the Plan this day link and never the Start tile (starting strips live walls)', () => {
    for (const date of ['2026-12-17', '2026-12-15']) {
      const html = renderToStaticMarkup(<NothingPlanned slug="sst" date={date} today="2026-12-16" day={day()} floor={floor} ropes={ropes} />);
      expect(html).toContain('Plan this day');
      expect(html).not.toContain('Start the day');
      expect(html).not.toContain('data-start-day');
    }
  });

  it('shows no picker while the gym’s today is still loading', () => {
    expect(showsPicker(day(), '2026-12-16', undefined, floor, ropes)).toBe(false);
    expect(showsPicker(day(), '2026-12-16', '2026-12-16', floor, ropes)).toBe(true);
    expect(showsPicker(day(), '2026-12-16', '2026-12-16', undefined, ropes)).toBe(false);
  });
});

describe('pressing the tile', () => {
  it('stays saved when the plan went in and the strip failed, so Start cannot run twice', async () => {
    fail = '/climbs/strip';
    const phases: Phase[] = [];
    let failed = 0;
    await pressStart((saved) => startDay('sst', '2026-12-16', day(), ['a'], noRope, saved), (p) => phases.push(p), () => failed++);
    expect(phases).toEqual(['working', 'saved', 'saved']);
    expect(failed).toBe(1);
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1);
  });

  it('logs a failure that is not a refusal (a bug), and still shakes the tile', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let failed = 0;
    await pressStart(async () => {
      throw new TypeError('boom');
    }, () => undefined, () => failed++);
    expect(failed).toBe(1);
    expect(log).toHaveBeenCalledTimes(1);
    log.mockClear();
    fail = '/gyms';
    await pressStart((saved) => startDay('sst', '2026-12-16', day(), ['a'], noRope, saved), () => undefined, () => undefined);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('frees the tile when the plan itself was refused', async () => {
    fail = '/gyms';
    const phases: Phase[] = [];
    await pressStart((saved) => startDay('sst', '2026-12-16', day(), ['a'], noRope, saved), (p) => phases.push(p), () => undefined);
    expect(phases).toEqual(['working', 'idle']);
  });
});
