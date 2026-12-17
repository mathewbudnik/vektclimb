// "My boulders keep getting reset and deleted" on the map board (owner, 2026-12-17). Each test states what a setter would
// expect; the diagnosis ones failed on main at 1da6614f, showing the cause.
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SetterClimb, SetterDay, SetterFloor } from '@vekt/shared';
import { SetterError } from '../api';
import { MapBoard, newChain, runTicket, ticketFor } from './MapBoard';
import { toGiveBack } from './mapSpots';

// The board's requests, answered by a fake server (`answer`), and recorded.
const calls: { method: string; path: string; body: unknown }[] = [];
let answer: (method: string, path: string) => unknown = () => ({});
vi.mock('../api', async (orig) => ({
  ...(await orig<typeof import('../api')>()),
  call: vi.fn(async (method: string, path: string, body: unknown) => {
    calls.push({ method, path, body });
    return answer(method, path);
  }),
}));
vi.mock('@vekt/shared', async (orig) => {
  const real = await orig<typeof import('@vekt/shared')>();
  return { ...real, SetterDaySchema: { ...real.SetterDaySchema, parse: (x: unknown) => x } };
});
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn(async () => undefined), cancelQueries: vi.fn(async () => undefined), setQueryData: vi.fn(), getQueryData: vi.fn() }) }));
// The map, stood in for: it hands the test the board's own wall-tap handler.
let onWall: (raw: string) => void = () => undefined;
vi.mock('../GymFloorMap', () => ({
  GymFloorMap: (p: { onWall: (raw: string) => void; layer: (o: unknown, walls: unknown[]) => { node: ReactNode }; floor: SetterFloor }) => {
    onWall = p.onWall;
    return <div>{p.layer({ view: { k: 1, x: 0, y: 0 }, angle: 0, size: [390, 844] }, p.floor.walls.map((wall) => ({ wall, height: 10 }))).node}</div>;
  },
}));

type DayWall = SetterDay['walls'][number];
const climb = (id: string, wallId: string, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: `set-${wallId}`, wallId, colorId: 'r', grade: 2, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
const wall = (id: string, climbs: SetterClimb[], stretches: DayWall['stretches']): DayWall => ({
  id, name: `Zone ${id}`, structure: 'Zones', wallOrder: 1, stretchSize: 4, targets: null, stretches, set: { id: `set-${id}`, status: 'pending', climbs }, otherPending: null,
  live: [], ageDays: null, rotationWeeks: 6,
});
// Wall A: you hold section 0 and have placed, graded and coloured three boulders there, none marked Finished yet.
const placedOnA = [0, 1, 2].map((pos) => climb(`a${pos}`, 'A', { claimedBy: 'me', stretch: 0, pos, grade: 3 + pos, colorId: 'o', version: 4 }));
const wallA = (stretchB: string | null) => [
  wall('A', [...placedOnA, climb('a-pool', 'A')], [{ n: 0, staffId: 'me' }]),
  wall('B', [0, 1, 2, 3].map((i) => climb(`b${i}`, 'B', { grade: i })), [{ n: 0, staffId: stretchB }]),
];
const dayWith = (stretchB: string | null): SetterDay =>
  ({ date: '2026-12-17', rev: 'r1', me: 'me', targets: null, maxGrade: 10, colors: [], clashes: [], names: { me: 'Max' }, warnings: [], staff: [], walls: wallA(stretchB) }) as unknown as SetterDay;
const floor = {
  walls: ['A', 'B'].map((id, i) => ({ id, name: `Zone ${id}`, polyline: [[0, i * 50], [240, i * 50]], parts: null, labelAt: [0, 0] })),
  floorLines: [],
} as unknown as SetterFloor;

describe('cause 1: taking a section on another wall puts your unfinished boulders back in the pool', () => {
  it('the pure rule: a section full of your placed, graded, coloured boulders is on the give-back list', () => {
    // What a setter expects: only a section with nothing placed in it may go back on its own.
    expect(toGiveBack(dayWith('me'), 'me', { wallId: 'B', n: 0 })).toEqual([]);
  });

  it('the board itself: tapping an Open section on wall B sends no release of your section on wall A', async () => {
    calls.length = 0;
    answer = () => dayWith('me');
    renderToStaticMarkup(<MapBoard slug="sst" day={dayWith(null)} floor={floor} />);
    onWall('sec:B:0'); // the Open label under wall B (an empty chip in that section goes the same way, MapBoard tapSpot -> tapSection)
    await vi.waitFor(() => expect(calls.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30)); // the rest of the take's queued work
    // On main the second request was POST /sets/set-A/stretches/0/release {unlessFinished: true}, which on the server
    // (claims.ts releaseWhere) clears claimed_by, stretch, pos and status of a0, a1, a2: they vanished from the wall.
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /sets/set-B/stretches/0/claim']);
  });

  it('an empty section you hold still goes back when you take another', () => {
    const day = dayWith('me');
    day.walls[0]!.stretches.push({ n: 1, staffId: 'me' });
    expect(toGiveBack(day, 'me', { wallId: 'B', n: 0 })).toEqual([{ setId: 'set-A', n: 1 }]);
    // ...unless a grade was tapped on a place there and not written yet.
    expect(toGiveBack(day, 'me', { wallId: 'B', n: 0 }, new Set(['A|1']))).toEqual([]);
  });
});

describe('the "You" label: giving back a section with boulders in it asks first', () => {
  const tapYou = async (confirm: boolean, day: SetterDay) => {
    calls.length = 0;
    answer = () => day;
    const ask = vi.fn(() => confirm);
    vi.stubGlobal('window', { confirm: ask });
    try {
      renderToStaticMarkup(<MapBoard slug="sst" day={day} floor={floor} />);
      onWall('sec:A:0');
      await new Promise((r) => setTimeout(r, 30));
    } finally {
      vi.unstubAllGlobals();
    }
    return { asked: ask.mock.calls.map((c) => (c as unknown[])[0]), sent: calls.map((c) => `${c.method} ${c.path}`) };
  };

  it('says how many boulders go back, and keeps the section on Cancel', async () => {
    expect(await tapYou(false, dayWith(null))).toEqual({ asked: ['Give back this section? Its 3 boulders go back to the pool.'], sent: [] });
  });

  it('gives it back on OK', async () => {
    expect(await tapYou(true, dayWith(null))).toEqual({ asked: ['Give back this section? Its 3 boulders go back to the pool.'], sent: ['POST /sets/set-A/stretches/0/release'] });
  });

  it('gives back an empty section with no question', async () => {
    const empty = dayWith(null);
    empty.walls[0]!.set!.climbs = [climb('a-pool', 'A')];
    expect(await tapYou(false, empty)).toEqual({ asked: [], sent: ['POST /sets/set-A/stretches/0/release'] });
  });
});

describe('cause 2: a second tap on the same chip in the window after its write lands is refused and wiped', () => {
  it('goes out at the version the first write left, not the stale cached one', async () => {
    // The server: the boulder is at version 1; a write must name the current version (PUT /climbs/:id/pair).
    const server = { version: 1 };
    const pair = async (version: number | null) => {
      if (version !== server.version) throw new SetterError(409, 'stale');
      return ++server.version;
    };
    // The day in the cache: changePair's answer is never put there, only the re-read brings the new version.
    const cached = { version: 1 };
    const chain = newChain();
    const wiped: string[] = [];
    const h = (name: string) => ({ onFail: () => wiped.push(name), refresh: async () => undefined });

    // Tap 1 (grade V5): ticket at the version on screen.
    const t1 = ticketFor(chain, cached.version);
    let t2: ReturnType<typeof ticketFor> | null = null;
    await runTicket(chain, t1, pair, {
      ...h('grade'),
      // While the re-read after tap 1 is on its way (the write has landed, pending is back to 0), the setter taps a colour.
      refresh: async () => {
        t2 = ticketFor(chain, cached.version);
        cached.version = server.version; // the re-read lands
      },
    });
    const second = await runTicket(chain, t2!, pair, h('colour'));
    // Fails: t2 went out at version 1 (the cache's), the server is at 2, the colour is refused and the chip's local values are wiped.
    expect({ second, wiped }).toEqual({ second: 'done', wiped: [] });
  });
});
