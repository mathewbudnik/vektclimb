// Round 3, track R: the rope pieces of the setter app's screens.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { anchorLayout, type SetterClimb, type SetterColor, type SetterDay, type SetterRopes } from '@vekt/shared';
import { wouldWarn } from '../board/board';
import { gradeColumns } from '../plan';
import { routesByAnchor } from '../wallList';
import { AnchorBoard } from './AnchorBoard';

const colors: SetterColor[] = [
  { id: 'red', name: 'Red', hex: '#ee2222', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' },
  { id: 'orange', name: 'Orange', hex: '#fd9827', hex2: null, gradeStart: null, gradeEnd: null, sort: 1, family: 'warm' },
  { id: 'blue', name: 'Blue', hex: '#376bfb', hex2: null, gradeStart: null, gradeEnd: null, sort: 2, family: 'cool' },
];
const climb = (id: string, o: Partial<SetterClimb>): SetterClimb => ({
  id, setId: 's', wallId: 'r1', colorId: 'blue', grade: 7, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...o,
});
const layout = anchorLayout(1, 8, null)!;
const day = (climbs: SetterClimb[]): SetterDay => ({
  date: '2026-12-08', rev: 'r', me: 'ana', targets: null, maxGrade: 10,
  walls: [{
    id: 'r1', name: 'The Bow', structure: 'The Bow', wallOrder: 0, stretchSize: 2, targets: null,
    stretches: Array.from({ length: 6 }, (_, n) => ({ n, staffId: n === 2 ? 'ana' : n === 0 ? 'ben' : null })),
    set: { id: 's', status: 'pending', climbs }, otherPending: null, live: [], ageDays: null, rotationWeeks: 8,
  }],
  colors, clashes: [], staff: [], names: { ana: 'Ana', ben: 'Ben' }, warnings: [],
});
const ropes: SetterRopes = {
  staleWeeksRope: null,
  limitWeeksRope: null,
  walls: [{ id: 'r1', kind: 'rope', anchorStart: 1, anchorEnd: 8, places: null, stretchSize: 2 }],
  blends: [['red', 'orange']],
  climbs: {},
};

describe('the anchor board', () => {
  it('draws eight anchors holding 1, 2, 1, 2 and six pairs, one on a single anchor and one across two', () => {
    const d = day([climb('a', { claimedBy: 'ana', stretch: 2, pos: 0, colorId: 'red', grade: 8 })]);
    const html = renderToStaticMarkup(
      <AnchorBoard tags={[]} day={d} wall={d.walls[0]!} layout={layout} colors={new Map(colors.map((c) => [c.id, c]))} admin={false} busy={false} warned={new Set()} highlighted={new Set()} onPlace={() => {}} onSlot={() => {}} onClaim={() => {}} onAssign={() => {}} onRelease={() => {}} />,
    );
    expect(html.split('<span>Anchor</span>').length - 1).toBe(8);
    expect(html).toContain('grid-column:5 / span 2'); // anchor 4 holds places 5 and 6
    expect(html).toContain('1 · Ben<span class="font-normal text-fg-muted"> · two anchors</span>');
    expect(html).toContain('3 · You<span class="font-normal text-fg-muted"> · one anchor</span>');
    expect(html).toContain('5.10b'); // the route's grade reads 5.x
    expect(html.match(/>Claim</g)).toHaveLength(4);
  });
});

describe('rope grids and lists', () => {
  it('a rope wall’s grid runs the whole route scale', () => {
    expect(gradeColumns(10, {}, 'rope')).toHaveLength(28); // 5.Intro to 5.14d, then no grade
    expect(gradeColumns(10, {})).toHaveLength(12); // boulders as before: V0 to V10, then no grade
  });
  it('lists routes by anchor and filters lead-only and top-rope routes', () => {
    const cs = [climb('x', {}), climb('y', {}), climb('z', { stripped: true })];
    const facts = { x: { anchor: 5, leadOnly: true }, y: { anchor: 2, leadOnly: false }, z: { anchor: 1, leadOnly: false } };
    expect(routesByAnchor(cs, facts, 'all').map((r) => [r.climb.id, r.anchor])).toEqual([['y', 2], ['x', 5]]);
    expect(routesByAnchor(cs, facts, 'lead').map((r) => r.climb.id)).toEqual(['x']);
    expect(routesByAnchor(cs, facts, 'toprope').map((r) => r.climb.id)).toEqual(['y']);
  });
  it('the pool sheet’s what-if warns about orange beside red on one anchor, with the rope read', () => {
    const d = day([climb('a', { claimedBy: 'ana', stretch: 2, pos: 0, colorId: 'red', grade: 8 }), climb('b', { colorId: 'orange', grade: 9 })]);
    expect(wouldWarn(d, 'b', 2, 1, null, ropes).map((w) => w.text)).toEqual(['Your red 5.10b and your orange 5.10c on anchor 4 will blend together']);
    // without the rope read the wall is checked as boulders
    expect(wouldWarn(d, 'b', 2, 1).map((w) => w.text)).toEqual(['Your red V8 is next to your orange V9: both warm colours', 'A full stretch only spans V8 to V9 (The Bow, stretch 3)']);
  });
});
