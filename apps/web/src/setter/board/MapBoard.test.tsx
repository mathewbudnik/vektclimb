import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { projector } from '@vekt/geometry';
import type { SetterClimb, SetterColor, SetterDay, SetterFloor } from '@vekt/shared';
import { SetterError } from '../api';
import { NotReadyError } from '../apiPublish';
import { MapBoard, PILL_MIN_H, chipRoom, chipSize, chipsDrawn, commit, holdsFinished, pinText, pressPublish, publishPillFor, frameOf, newChain, nextSpot, runPair, runTicket, sectionMarks, selectionOn, settleLocal, shownOf, swappableOn, pillFace, ticketFor, wallsText, headLine, plasticRows, type Local } from './MapBoard';
import { markPaint } from '../Swatch';
import { sectionsOf, spotKey, spotsOf, type Spot } from './mapSpots';

vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn(), cancelQueries: vi.fn(), setQueryData: vi.fn(), getQueryData: vi.fn() }), useQuery: () => ({ data: undefined }) }));
// The wall chip's menu and the views read the gym's tags and can open the wall page.
vi.mock('../apiTags', () => ({ useGymTags: () => ({ data: [] }) }));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));
// The map, stood in for: it draws the board's own layer at a fixed view, and every name tag the board gives it.
vi.mock('../GymFloorMap', () => ({
  GymFloorMap: ({ layer, nameTag, floor }: { layer: (o: unknown, walls: unknown[]) => { node: ReactNode }; nameTag: (id: string) => { node: ReactNode } | null; floor: SetterFloor }) => (
    <div data-map>
      {layer({ view: { k: 1, x: 0, y: 0 }, angle: 0, size: [390, 844] }, floor.walls.map((wall) => ({ wall, height: 10 }))).node}
      {floor.walls.map((w) => (
        <span key={w.id} data-tag-of={w.id}>
          {nameTag(w.id)?.node ?? 'none'}
        </span>
      ))}
    </div>
  ),
}));

type DayWall = SetterDay['walls'][number];
const climb = (id: string, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId: 'g', grade: 2, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
const LINE: [number, number][] = [[0, 0], [240, 0]];
const wall = (climbs: SetterClimb[], stretches: DayWall['stretches']): DayWall => ({
  id: 'a', name: 'Zone 7', structure: 'Zones', wallOrder: 1, stretchSize: 4, targets: null, stretches, set: { id: 's', status: 'pending', climbs }, otherPending: null,
  live: [], ageDays: null, rotationWeeks: 6,
});
const pool = (n: number) => Array.from({ length: n }, (_, i) => climb(`p${i}`, { grade: i }));
const mine = (id: string, stretch: number, pos: number, over: Partial<SetterClimb> = {}) => climb(id, { claimedBy: 'me', stretch, pos, colorId: 'r', grade: 3, ...over });

describe('a write on the board', () => {
  it('re-reads the day after it lands, and only then', async () => {
    const order: string[] = [];
    const onFail = vi.fn();
    await commit(async () => void order.push('write'), { onFail, refresh: async () => void order.push('read') });
    expect(order).toEqual(['write', 'read']);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('logs a failure that is not a refusal (a bug), and keeps quiet on a refusal; either way the chip shakes and the day re-reads', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onFail = vi.fn();
    const refresh = vi.fn(async () => undefined);
    await commit(async () => {
      throw new SetterError(409, 'stale');
    }, { onFail, refresh });
    await commit(async () => {
      throw new NotReadyError([]);
    }, { onFail, refresh });
    expect(log).not.toHaveBeenCalled();
    const bug = new TypeError('x is undefined');
    await commit(async () => {
      throw bug;
    }, { onFail, refresh });
    expect(log).toHaveBeenCalledWith(bug);
    expect([onFail.mock.calls.length, refresh.mock.calls.length]).toEqual([3, 3]);
    // The refusal goes to onFail, so the pink Publish can say why it was refused.
    expect(onFail.mock.calls[0]![0]).toBeInstanceOf(SetterError);
    expect(onFail.mock.calls[2]![0]).toBe(bug);
    log.mockRestore();
  });

  it('a stale write puts the chip back: it shakes, the day re-reads and the chip shows the winner’s grade and colour, with no message', async () => {
    const at = { wallId: 'a', stretch: 0, pos: 0 };
    const k = spotKey(at);
    const before: Spot = { ...at, climb: mine('c', 0, 0, { grade: 3, colorId: 'g', version: 1 }), holder: 'me', at: [0, 0] };
    // This setter taps V6 red on the boulder they see at version 1: the chip shows it at once, while the write is out.
    const tapped: Local = { grade: 6, colorId: 'r' };
    let local: Record<string, Local> = { [k]: tapped };
    expect(shownOf(before, local[k])).toEqual({ grade: 6, colorId: 'r', done: false });
    const chain = newChain();
    const ticket = ticketFor(chain, 1);
    // Someone else changed it to V4 blue (version 2) a moment before: the server refuses version 1 as stale.
    let server = before;
    const sent: (number | null)[] = [];
    const shook: string[] = [];
    const outcome = await runTicket(
      chain,
      ticket,
      async (version) => {
        sent.push(version);
        throw new SetterError(409, 'stale');
      },
      {
        onFail: () => {
          local = settleLocal(local, k);
          shook.push(k);
        },
        refresh: async () => {
          server = { ...before, climb: mine('c', 0, 0, { grade: 4, colorId: 'b', version: 2 }) };
        },
      },
    );
    expect(sent).toEqual([1]);
    expect(outcome).toBe('failed');
    expect(shook).toEqual([k]);
    expect(local).toEqual({});
    expect(shownOf(server, local[k])).toEqual({ grade: 4, colorId: 'b', done: false });
  });

  it('a write queued behind one that goes stale never goes out, so it can’t overwrite the winner', async () => {
    const chain = newChain();
    // V6 then red, tapped quickly on the boulder seen at version 1; both are queued.
    const first = ticketFor(chain, 1);
    const second = ticketFor(chain, 1);
    const sent: string[] = [];
    const onFail = vi.fn();
    const refresh = async () => undefined;
    expect(
      await runTicket(chain, first, async () => {
        sent.push('V6');
        throw new SetterError(409, 'stale');
      }, { onFail, refresh }),
    ).toBe('failed');
    // The refresh brought in the winner's version 2, but the red tap was made on version 1: it is dropped.
    expect(await runTicket(chain, second, async (v) => (sent.push(`red@${v}`), 3), { onFail, refresh })).toBe('dropped');
    expect(sent).toEqual(['V6']);
    expect(onFail).toHaveBeenCalledTimes(1);
    // A tap made after that starts again from the boulder as it is then.
    const later = ticketFor(chain, 2);
    expect(await runTicket(chain, later, async (v) => (sent.push(`green@${v}`), 3), { onFail, refresh })).toBe('done');
    expect(sent).toEqual(['V6', 'green@2']);
  });

  it('a queued write goes out at the version its own chip’s last write left, not one a re-read brought in', async () => {
    const chain = newChain();
    const first = ticketFor(chain, 1);
    const second = ticketFor(chain, 1);
    const sent: (number | null)[] = [];
    const h = { onFail: vi.fn(), refresh: async () => undefined };
    await runTicket(chain, first, async (v) => (sent.push(v), 2), h);
    // Meanwhile someone else's change (version 3) came in with the re-read; the second write still says 2, so the server can refuse it.
    await runTicket(chain, second, async (v) => (sent.push(v), 4), h);
    expect(sent).toEqual([1, 2]);
  });

  it('a swap goes out at both chips’ versions in one write and leaves both chains at the versions it answers', async () => {
    const [a, b] = [newChain(), newChain()];
    const pair = [[a, ticketFor(a, 3)], [b, ticketFor(b, 7)]] as const;
    // A tap on either chip while the swap is in line goes out at the version the swap leaves.
    const next = ticketFor(b, 7);
    const sent: (number | null)[][] = [];
    const h = { onFail: vi.fn(), refresh: vi.fn(async () => undefined) };
    expect(await runPair(pair, async (v) => (sent.push(v), [4, 8]), h)).toBe('done');
    expect(sent).toEqual([[3, 7]]);
    expect([a.version, a.pending, b.version, b.pending]).toEqual([4, 0, 8, 1]);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    const later: (number | null)[] = [];
    await runTicket(b, next, async (v) => (later.push(v), 9), h);
    expect(later).toEqual([8]);
  });

  it('a refused swap shakes once and drops the writes queued behind it on both chips', async () => {
    const [a, b] = [newChain(), newChain()];
    const pair = [[a, ticketFor(a, 3)], [b, ticketFor(b, 7)]] as const;
    const behindA = ticketFor(a, 3);
    const behindB = ticketFor(b, 7);
    const h = { onFail: vi.fn(), refresh: async () => undefined };
    expect(await runPair(pair, async () => Promise.reject(new SetterError(409, 'stale')), h)).toBe('failed');
    expect(h.onFail).toHaveBeenCalledTimes(1);
    expect(await runTicket(a, behindA, async () => 1, h)).toBe('dropped');
    expect(await runTicket(b, behindB, async () => 1, h)).toBe('dropped');
    expect([a.pending, b.pending]).toEqual([0, 0]);
  });

  it('a swap queued behind a write that went stale never goes out, and gives the other chip its place in line back', async () => {
    const [a, b] = [newChain(), newChain()];
    const first = ticketFor(a, 3);
    const pair = [[a, ticketFor(a, 3)], [b, ticketFor(b, 7)]] as const;
    const h = { onFail: vi.fn(), refresh: async () => undefined };
    await runTicket(a, first, async () => Promise.reject(new SetterError(409, 'stale')), h);
    const work = vi.fn(async () => [1, 1] as [number, number]);
    expect(await runPair(pair, work, h)).toBe('dropped');
    expect(work).not.toHaveBeenCalled();
    expect(b.pending).toBe(0);
    // b's next tap goes out at the version on screen, not behind a swap that never happened.
    expect(ticketFor(b, 7).version).toBe(7);
  });

  it('clears a chip’s local values after its write only if nothing newer was tapped meanwhile', () => {
    const first: Local = { grade: 2, colorId: 'r' };
    const newer: Local = { grade: 5, colorId: 'r' };
    expect(settleLocal({ k: first }, 'k', first)).toEqual({});
    expect(settleLocal({ k: newer }, 'k', first)).toEqual({ k: newer });
  });
});

describe('what a chip shows', () => {
  const s: Spot = { wallId: 'a', stretch: 0, pos: 0, climb: mine('c', 0, 0, { status: 5 }), holder: 'me', at: [0, 0] };
  it('is the saved climb, with a tapped grade or colour over it', () => {
    expect(shownOf(s)).toEqual({ grade: 3, colorId: 'r', done: true });
    expect(shownOf(s, { grade: 8 })).toEqual({ grade: 8, colorId: 'r', done: true });
    expect(shownOf({ ...s, climb: null }, { grade: 1 })).toEqual({ grade: 1, colorId: null, done: false });
  });
});

describe('the next spot after a colour lands', () => {
  const w = wall([mine('a0', 0, 0), mine('a2', 0, 2, { colorId: null }), ...pool(6)], [{ n: 0, staffId: 'me' }, { n: 1, staffId: 'jo' }]);
  const spots = spotsOf(w, LINE);
  const key = (pos: number, stretch = 0) => spotKey({ wallId: 'a', stretch, pos });
  it('is your next spot along the wall with no grade or no colour, coming round to the start', () => {
    expect(nextSpot(spots, key(0), 'me', (s) => shownOf(s))).toBe(key(1));
    expect(nextSpot(spots, key(3), 'me', (s) => shownOf(s))).toBe(key(1));
    // a spot painted a moment ago (its local values) counts as done
    const local: Record<string, Local> = { [key(1)]: { grade: 2, colorId: 'b' } };
    expect(nextSpot(spots, key(1), 'me', (s) => shownOf(s, local[spotKey(s)]))).toBe(key(2));
  });
  it('is nothing when all yours are graded and coloured', () => {
    const full = wall([0, 1, 2, 3].map((p) => mine(`m${p}`, 0, p)), [{ n: 0, staffId: 'me' }]);
    expect(nextSpot(spotsOf(full, LINE), key(0), 'me', (s) => shownOf(s))).toBeNull();
  });
});

describe('sections on the wall', () => {
  const w = wall(pool(12), [{ n: 0, staffId: 'me' }, { n: 1, staffId: null }, { n: 2, staffId: 'jo' }]);
  const spots = spotsOf(w, LINE);
  const marks = sectionMarks(sectionsOf(w, spots), (s) => ({ x: s.at[0], y: 100, h: 20 }), 'me', () => 'JR');
  it('labels each section under its boulders: You, Open or the holder’s initials', () => {
    expect(marks.labels.map((l) => [l.n, l.kind, l.text])).toEqual([
      [0, 'you', 'You'],
      [1, 'open', 'Open'],
      [2, 'them', 'JR'],
    ]);
    expect(marks.labels[0]!.x).toBe((spots[0]!.at[0] + spots[3]!.at[0]) / 2);
    expect(marks.labels[0]!.y).toBeGreaterThan(110);
  });
  it('puts the label beside the boulders on a wall that runs down the screen', () => {
    const down = sectionMarks(sectionsOf(w, spots), (s) => ({ x: 100, y: s.at[0], h: 20 }), 'me', () => 'JR');
    expect(down.labels[0]!.x).toBeGreaterThan(115);
    expect(down.labels[0]!.y).toBe((spots[0]!.at[0] + spots[3]!.at[0]) / 2);
  });
  it('draws a divider between neighbouring sections, halfway between them, across the wall', () => {
    expect(marks.dividers.map((d) => d.x)).toEqual([(spots[3]!.at[0] + spots[4]!.at[0]) / 2, (spots[7]!.at[0] + spots[8]!.at[0]) / 2]);
    expect(marks.dividers.map((d) => d.y)).toEqual([100, 100]);
    // The wall runs across the screen: the divider stands up.
    expect(Math.abs(Math.sin((marks.dividers[0]!.deg * Math.PI) / 180))).toBeCloseTo(1);
  });
  it('lays the divider across a wall that runs down the screen', () => {
    const down = sectionMarks(sectionsOf(w, spots), (s) => ({ x: 100, y: s.at[0], h: 20 }), 'me', () => 'JR');
    expect(down.dividers[0]).toMatchObject({ x: 100, y: (spots[3]!.at[0] + spots[4]!.at[0]) / 2 });
    expect(Math.abs(Math.cos((down.dividers[0]!.deg * Math.PI) / 180))).toBeCloseTo(1);
    // Long enough to cross the boulders' width (a chip is about 1.55 times as wide as it is tall).
    expect(down.dividers[0]!.len).toBeGreaterThan(31);
  });
  it('lays the divider across a diagonal wall', () => {
    const diag = sectionMarks(sectionsOf(w, spots), (s) => ({ x: s.at[0], y: s.at[0], h: 20 }), 'me', () => 'JR');
    expect(((diag.dividers[0]!.deg % 180) + 180) % 180).toBeCloseTo(135);
  });
});

describe('framing a long wall', () => {
  const atPi2 = (s: Spot) => projector({ angle: Math.PI / 2 })(s.at[0], s.at[1]);
  // 24 spots 10 units apart along x: at 27 px a gap, the whole wall is far wider than a phone.
  const long = Array.from({ length: 24 }, (_, i): Spot => ({ wallId: 'a', stretch: Math.floor(i / 4), pos: i % 4, climb: null, holder: null, at: [i * 10, 0] }));
  const frame = (anchor: number[]) => frameOf(long, anchor.map((i) => spotKey(long[i]!)), atPi2, [390, 500])!;
  it('zooms in until the chips are 24 px wide, and opens on your section', () => {
    const f = frame([12, 13, 14, 15]);
    const xs = f.points.map((p) => p[0]);
    expect(f.points.length).toBeLessThan(long.length);
    expect(xs).toContain(120);
    expect(xs).toContain(150);
    // on screen the room between two chips is 27 px at that zoom, which leaves a 24 px chip
    const proj = projector({ angle: Math.PI / 2 });
    const [a, b] = [proj(0, 0), proj(10, 0)];
    expect(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]) * (31 / 20)) * f.atLeast).toBeCloseTo(27);
    // and what it frames fits across the phone at that zoom
    const ends = [proj(Math.min(...xs), 0), proj(Math.max(...xs), 0)];
    expect(Math.abs(ends[0]![0] - ends[1]![0]) * f.atLeast).toBeLessThanOrEqual(390 - 48);
  });
  it('opens on the start of the wall when you hold nothing there', () => {
    expect(frame([0, 1, 2, 3]).points[0]).toEqual([0, 0]);
  });
  it('keeps a tight pair further along the wall out of the frame instead of zooming in on it', () => {
    const tight = long.map((s, i) => (i === 22 ? { ...s, at: [long[21]!.at[0] + 1, 0] as [number, number] } : s));
    const f = frameOf(tight, [4, 5, 6, 7].map((i) => spotKey(tight[i]!)), atPi2, [390, 500])!;
    expect(f.atLeast).toBeCloseTo(frame([4, 5, 6, 7]).atLeast);
    expect(f.points).not.toContainEqual(tight[22]!.at);
  });
  it('frames the whole wall when it fits', () => {
    const short = long.slice(0, 5);
    expect(frameOf(short, [spotKey(short[0]!)], atPi2, [390, 500])!.points).toHaveLength(5);
  });
});

describe('the map board', () => {
  const colour = (id: string, name: string): SetterColor => ({ id, name, hex: '#888888', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'cool' });
  const day = {
    date: '2026-12-16', rev: 'r1', me: 'me', targets: null, maxGrade: 10, colors: [colour('r', 'Red'), colour('o', 'Orange')], clashes: [], names: { me: 'Max Tran', jo: 'Jo Reyes' }, warnings: [],
    staff: [{ id: 'me', email: 'm@t', name: 'Max Tran', role: 'setter', joined: true }, { id: 'jo', email: 'j@t', name: 'Jo Reyes', role: 'setter', joined: true }],
    walls: [wall([mine('a', 0, 0, { colorId: 'r' }), mine('b', 0, 1, { colorId: 'o' }), ...pool(6)], [{ n: 0, staffId: 'me' }, { n: 1, staffId: 'jo' }])],
  } as unknown as SetterDay;
  const floor = { walls: [{ id: 'a', name: 'Zone 7', polyline: LINE, parts: null, labelAt: [0, 0] }], floorLines: [] } as unknown as SetterFloor;
  const out = renderToStaticMarkup(<MapBoard slug="sst" day={day} floor={floor} />);
  it('draws the placed boulders and only your next empty place, each as a pill: no rows of empty boxes, no dashed box, nothing faded', () => {
    // Placed: a|0|0 and a|0|1 (yours); a|0|2 is your next place to fill; your a|0|3 and Jo's empty a|1|* stay off the wall.
    expect([...out.matchAll(/data-spot="([^"]+)"/g)].map((m) => m[1])).toEqual(['a|0|0', 'a|0|1', 'a|0|2']);
    expect(out).not.toMatch(/data-spot="[^>]*dashed/);
    expect(out).not.toContain('data-spot-small');
    expect(out).not.toMatch(/data-spot="[^>]*opacity:0\.4/);
    expect(out).not.toMatch(/data-spot="[^>]*border-radius:4px/);
  });
  it('anchors each boulder to its plan point, moved by translate (its transform is its own scale), so it turns with the map', () => {
    const chips = [...out.matchAll(/<div[^>]*data-spot="[^"]*"[^>]*>/g)].map((m) => m[0]);
    expect(chips).toHaveLength(3);
    for (const c of chips) {
      expect(c).toMatch(/data-live-at="-?[\d.e-]+ -?[\d.e-]+ -?[\d.e-]+"/);
      expect(c).toContain('data-live-prop="translate"');
      // A transition on translate would make the chip lag behind the map.
      expect(c).toContain('transition-[transform]');
    }
  });
  it('heads the day with Today on the gym’s today and the date on any other day, on the wall chip top left', () => {
    expect(headLine('2026-12-16', '2026-12-16', 3, 0)).toBe('Today · 3 walls');
    expect(headLine('2026-12-19', '2026-12-16', 1, 1)).toBe('Sat 19 Dec · 1 wall · 1 up');
    expect(out).toMatch(/data-wall-chip[^>]*>.*Today · 1 wall/);
  });
  it('has nothing over the bottom of the map: no zone strip, no publish tile and no day head in the middle', () => {
    expect(out).not.toContain('data-zone-strip');
    expect(out).not.toContain('data-publish-tile');
    expect(out).not.toContain('data-day-head');
    expect(out).not.toContain('data-pill="publish"');
  });
  it('has no dock line, no warm dots and no initials by the wall’s name', () => {
    expect(out).not.toContain('data-dock');
    expect(out).not.toContain('data-warm-dot');
    expect(out).not.toContain('data-initials');
    expect(out).toMatch(/data-tag-of="a"><span data-pin="mine"/);
    expect(out).not.toMatch(/Tap |swap|warm/i);
  });
});

describe('a chip', () => {
  it('draws only when it is big enough for its grade: "V13" on a pill at least as tall as an opened wall’s narrowest chip', () => {
    expect(PILL_MIN_H).toBe(15);
    expect(chipsDrawn([20, 15, 15], true)).toEqual([true, true, true]);
  });
  it('on a wall that isn’t opened, draws all of the wall’s chips or none (its pin speaks for it)', () => {
    expect(chipsDrawn([20, 20, 14], false)).toEqual([false, false, false]);
    expect(chipsDrawn([20, 16, 15], false)).toEqual([true, true, true]);
  });
  it('on the opened wall, draws each one that fits and leaves out a squeezed one', () => {
    expect(chipsDrawn([20, 9, 20], true)).toEqual([true, false, true]);
  });
  it('never drops a placed boulder on the opened wall, however narrow its section: three placed chips draw at the smallest readable size', () => {
    // One section 20 px long on screen, at the scale the board's map stand-in draws a 390 px phone (k = 1): the whole-zone
    // framing squeezes the chips far below PILL_MIN_H.
    const w = wall([mine('c0', 0, 0), mine('c1', 0, 1), mine('c2', 0, 2), ...pool(1)], [{ n: 0, staffId: 'me' }]);
    const spots = spotsOf(w, [[0, 0], [20, 0]]);
    expect(spots.map((s) => !!s.climb)).toEqual([true, true, true, false]);
    const room = chipRoom(spots.map((s) => ({ k: spotKey(s), wallId: s.wallId, x: s.at[0], y: s.at[1] })));
    const squeezed = spots.map((s) => chipSize(room.get(spotKey(s)) ?? Infinity, false, false));
    expect(chipsDrawn(squeezed.map(([, h]) => h), true)).toEqual([false, false, false, false]);
    // Placed (kept): drawn at CHIP by PILL_MIN_H, over their neighbours; the empty place may still drop out.
    const sizes = spots.map((s) => chipSize(room.get(spotKey(s)) ?? Infinity, false, !!s.climb));
    expect(sizes.slice(0, 3)).toEqual([[24, PILL_MIN_H], [24, PILL_MIN_H], [24, PILL_MIN_H]]);
    expect(chipsDrawn(sizes.map(([, h]) => h), true)).toEqual([true, true, true, false]);
  });
  it('keeps its own size when it has the room, and the selected or held chip is always full size', () => {
    expect(chipSize(Infinity, false, true)).toEqual([31, 20]);
    expect(chipSize(28, false, true)).toEqual([25, 16]);
    expect(chipSize(4, true, false)).toEqual([31, 20]);
  });
  it('is the grade pill in the hold colour, white text on a dark colour with a light edge', () => {
    expect(pillFace('#fffd38', 5)).toEqual({ background: markPaint('#fffd38'), ink: '#16141C', edge: null, text: 'V5' });
    expect(pillFace('#000000', 13)).toMatchObject({ background: markPaint('#000000'), ink: '#F4F3F7', text: 'V13' });
    expect(pillFace('#000000', 13).edge).toMatch(/inset/);
  });
  it('is light grey with its grade before a colour, and a quiet pill with no text, no dash and a thin inset edge when empty', () => {
    expect(pillFace(null, 4)).toMatchObject({ background: '#D9D8DE', text: 'V4' });
    const empty = pillFace(null, null);
    expect(empty.text).toBeNull();
    expect(empty.background).toBe('rgb(255 255 255 / 0.09)');
    expect(empty.edge).toBe('inset 0 0 0 1px rgb(255 255 255 / 0.22)');
  });
});

describe('a wall’s pin', () => {
  const st = (over: Partial<Parameters<typeof pinText>[0]> = {}) => ({ open: 0, mine: false, finished: 0, total: 8, ready: false, ...over });
  it('says how many sections nobody has taken', () => {
    expect(pinText(st({ open: 2 }), false)).toBe('2 open');
  });
  it('says your progress when you hold a section', () => {
    expect(pinText(st({ mine: true, finished: 11, total: 13 }), false)).toBe('you · 11/13 ✓');
  });
  it('says ready when every boulder is finished', () => {
    expect(pinText(st({ ready: true, mine: true, finished: 8 }), false)).toBe('ready');
  });
  it('says up for a wall published today, over everything else', () => {
    expect(pinText(st({ ready: true, mine: true, open: 1 }), true)).toBe('up');
  });
  it('says nothing when every section is held by others', () => {
    expect(pinText(st(), false)).toBe('');
  });
  it('shows open sections ahead of nothing but behind yours', () => {
    expect(pinText(st({ open: 1, mine: true, finished: 2, total: 4 }), false)).toBe('you · 2/4 ✓');
  });
});

describe('the gym view’s header', () => {
  const colour = (id: string): SetterColor => ({ id, name: id, hex: '#888888', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'cool' });
  const base = (status: 'pending' | 'current', id = 'a'): DayWall => ({ ...wall([mine('a', 0, 0), ...pool(3)], [{ n: 0, staffId: 'me' }]), id, set: { id: `s${id}`, status, climbs: [mine('a', 0, 0), ...pool(3)] } });
  const day = {
    date: '2026-12-16', rev: 'r1', me: 'me', targets: null, maxGrade: 10, colors: [colour('r')], clashes: [], names: { me: 'Max Tran' }, warnings: [], staff: [],
    walls: [base('pending', 'a'), base('current', 'b')],
  } as unknown as SetterDay;
  const floor = { walls: ['a', 'b'].map((id) => ({ id, name: 'Zone 7', polyline: LINE, parts: null, labelAt: [0, 0] })), floorLines: [] } as unknown as SetterFloor;
  const out = renderToStaticMarkup(<MapBoard slug="sst" day={day} floor={floor} />);
  it('counts today’s walls with those already up, and what is still needed', () => {
    expect(out).toContain('Today · 2 walls · 1 up');
    expect(out).toContain('0 still needed');
  });
  it('says 1 wall, not 1 walls', () => {
    expect(wallsText(1)).toBe('1 wall');
    expect(wallsText(0)).toBe('0 walls');
    expect(wallsText(3)).toBe('3 walls');
    const one = renderToStaticMarkup(<MapBoard slug="sst" day={{ ...day, walls: [base('pending', 'a')] }} floor={floor} />);
    expect(one).toContain('Today · 1 wall<');
  });
  it('puts a status beside each wall', () => {
    expect(out).toMatch(/data-tag-of="a"><[^>]*data-pin="mine"[^>]*>you · 0\/4 ✓/);
    expect(out).toMatch(/data-tag-of="b"><[^>]*data-pin="up"[^>]*>up</);
  });
});

describe('publishing from the pink pill', () => {
  const done = (id: string, stretch: number, pos: number) => mine(id, stretch, pos, { status: 5 });
  const ready = wall([done('a', 0, 0), done('b', 0, 1), done('c', 0, 2)], [{ n: 0, staffId: 'me' }]);
  const unfinished = wall([done('a', 0, 0), done('b', 0, 1), mine('c', 0, 2)], [{ n: 0, staffId: 'me' }]);
  it('offers Publish on a zone not up yet, finished or not (publishing all is still allowed with Not set climbs)', () => {
    expect(publishPillFor(ready)).toEqual({ setId: 's', n: 3, finished: true, why: null });
    expect(publishPillFor(unfinished)).toEqual({ setId: 's', n: 3, finished: false, why: null });
    expect(publishPillFor({ ...ready, set: { ...ready.set!, status: 'current' } })).toBeNull();
    expect(publishPillFor(undefined)).toBeNull();
  });
  it('is grey with the reason while a climb has no grade or color: whole sets only (D11)', () => {
    const half = wall([done('a', 0, 0), mine('b', 0, 1, { colorId: null }), mine('c', 0, 2, { grade: null })], [{ n: 0, staffId: 'me' }]);
    expect(publishPillFor(half)?.why).toBe('2 climbs left to set');
  });
  it('a refused publish fails with its reason and re-reads the day', async () => {
    const refresh = vi.fn(async () => undefined);
    const onFail = vi.fn();
    const onUp = vi.fn();
    const no = new NotReadyError([]);
    await pressPublish('s', { publish: async () => { throw no; }, onUp, onFail, refresh });
    expect(onUp).not.toHaveBeenCalled();
    expect(onFail).toHaveBeenCalledWith(no);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it('goes back to the gym on success and still re-reads', async () => {
    const refresh = vi.fn(async () => undefined);
    const [onUp, onFail] = [vi.fn(), vi.fn()];
    await pressPublish('s', { publish: async () => ({}), onUp, onFail, refresh });
    expect([onUp.mock.calls.length, onFail.mock.calls.length, refresh.mock.calls.length]).toEqual([1, 0, 1]);
  });
});

describe('giving back a section', () => {
  const at = (stretch: number, pos: number, c: SetterClimb | null): Spot => ({ wallId: 'a', stretch, pos, climb: c, holder: 'me', at: [0, 0] });
  const w = wall([mine('x', 0, 0), mine('y', 0, 1), mine('z', 1, 0, { status: 5 })], [{ n: 0, staffId: 'me' }, { n: 1, staffId: 'me' }]);
  const spots = [at(0, 0, w.set!.climbs[0]!), at(0, 1, w.set!.climbs[1]!), at(1, 0, w.set!.climbs[2]!)];
  it('is refused for a section the server has a finished boulder in', () => {
    expect(holdsFinished(w, 1, spots, (s) => shownOf(s))).toBe(true);
  });
  it('is refused while your own Finished is tapped but not written yet', () => {
    const local: Record<string, Local> = { [spotKey(spots[1]!)]: { done: true } };
    expect(holdsFinished(w, 0, spots, (s) => shownOf(s))).toBe(false);
    expect(holdsFinished(w, 0, spots, (s) => shownOf(s, local[spotKey(s)]))).toBe(true);
  });
  it('goes ahead for a section with nothing finished, here or on the server', () => {
    expect(holdsFinished(w, 0, spots, (s) => shownOf(s))).toBe(false);
  });
});

describe('a wall that is up', () => {
  const pending = wall([mine('x', 0, 0)], [{ n: 0, staffId: 'me' }]);
  const up: DayWall = { ...pending, set: { ...pending.set!, status: 'current' } };
  const spot: Spot = { wallId: 'a', stretch: 0, pos: 0, climb: pending.set!.climbs[0]!, holder: 'me', at: [0, 0] };
  it('opens with nothing selected: a tap on its boulder opens no grade panel', () => {
    expect(selectionOn(up, 'a|0|0')).toBeNull();
    expect(selectionOn(pending, 'a|0|0')).toBe('a|0|0');
    expect(selectionOn(undefined, 'a|0|0')).toBeNull();
  });
  it('lets none of its boulders lift for a swap', () => {
    expect(swappableOn(spot, 'a', up, false)).toBe(false);
    expect(swappableOn(spot, 'a', pending, false)).toBe(true);
    expect(swappableOn(spot, 'a', pending, true)).toBe(false);
  });
});

describe('Send to Plastic in the wall chip’s menu', () => {
  it('is a row only for an owner of a gym run by VEKT', () => {
    expect(plasticRows(undefined)).toEqual([]);
    expect(plasticRows({ enabled: true, runByVekt: false })).toEqual([]);
    expect(plasticRows({ enabled: true, runByVekt: true })).toEqual([{ id: 'plastic', label: 'Send to Plastic', icon: 'arrowRightS' }]);
  });
});
