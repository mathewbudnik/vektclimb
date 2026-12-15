import { wallParts } from '@vekt/geometry';
import { GYM_WALLS, accentFor, pieceName, type GymPayload } from '@vekt/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { graded } from './model';
import { GAP, lineDist, trim, zoneEdges, type Pt3 } from './zoneEdgeGeometry';

// The Silver Street payload the e2e specs mock.
const payload = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
// The app shows walls by their on-screen names ("Comp Wall 13"); the payload carries Plastic's ("Zone 13").
const shown = payload.walls.map((w) => ({ ...w, name: pieceName('sst', w.name) }));
const edges = zoneEdges('sst', shown, payload.climbs);
const flat = (l: Pt3[]): [number, number][] => l.map(([x, y]) => [x, y]);

/** Distance from a point to the outline of the part it should lie on (a rib's line or a block's closed outline). */
const toWall = (p: [number, number], w: GymPayload['walls'][number]) =>
  Math.min(...wallParts(w).map((part) => lineDist(p, part.kind === 'rib' ? part.line : [...part.poly, part.poly[0]!])));

describe('zone edges at Silver Street', () => {
  it('gives every zone of every named wall a segment', () => {
    const listed = GYM_WALLS.sst.structures.flatMap((s) => Object.keys(s.pieces));
    expect(payload.walls.map((w) => w.name).sort()).toEqual([...listed].sort());
    expect(edges.map((e) => e.name).sort()).toEqual(listed.map((n) => pieceName('sst', n)).sort());
    expect(zoneEdges('sst', payload.walls, payload.climbs)).toHaveLength(listed.length); // Plastic's own names work too
    for (const e of edges) expect(e.lines.length, e.name).toBeGreaterThan(0);
  });

  it('colours each segment with its wall family, medium strength', () => {
    const by = new Map(edges.map((e) => [e.name, e]));
    expect(by.get('Hummingbird 6')!.colour).toBe(accentFor('sky', 'medium'));
    expect(by.get('Comp Wall 13')!.colour).toBe(accentFor('turquoise', 'medium'));
    expect(by.get('Pearl Portside')!.colour).toBe(accentFor('pearl', 'medium'));
    expect(by.get('Arch')!.colour).toBe(accentFor('turquoise', 'medium'));
  });

  it('keeps every segment on its own wall edge', () => {
    for (const e of edges) {
      const w = shown.find((x) => x.id === e.wallId)!;
      for (const l of e.lines) for (const p of flat(l)) expect(toWall(p, w), `${e.name} at ${p}`).toBeLessThan(0.5);
    }
  });

  it('keeps segments of different zones apart', () => {
    for (const a of edges)
      for (const b of edges) {
        if (a.wallId >= b.wallId) continue;
        for (const la of a.lines) for (const lb of b.lines) for (const p of flat(la)) expect(lineDist(p, flat(lb)), `${a.name} / ${b.name}`).toBeGreaterThan(0.2);
      }
  });

  it('counts graded climbs, as the payload has them', () => {
    for (const e of edges) expect(e.count, e.name).toBe(payload.climbs.filter((c) => c.wallId === e.wallId && graded(c)).length);
    expect(edges.reduce((n, e) => n + e.count, 0)).toBe(payload.climbs.filter(graded).length);
  });

  it('puts the count on the segment', () => {
    for (const e of edges) {
      const w = shown.find((x) => x.id === e.wallId)!;
      expect(toWall([e.mid[0], e.mid[1]], w), e.name).toBeLessThan(0.5);
    }
  });

  it('leaves a zone with no colour family without a segment', () => {
    const renamed = payload.walls.map((w) => ({ ...w, name: `Dome ${w.id}` }));
    expect(zoneEdges('sst', renamed, payload.climbs)).toEqual([]);
    expect(zoneEdges('memorial', payload.walls, payload.climbs)).toEqual([]);
  });
});

describe('neighbours', () => {
  it('does not treat two walls with no region as neighbours', () => {
    const pearl = shown.filter((w) => w.name.startsWith('Pearl') && w.regionId !== null);
    expect(pearl.length).toBeGreaterThan(1);
    const total = (ws: typeof shown) => zoneEdges('sst', ws, payload.climbs).filter((e) => pearl.some((p) => p.id === e.wallId)).reduce((n, e) => n + e.lines.reduce((m, l) => m + l.length, 0), 0);
    const joined = total(shown);
    // With their region gone the shared edge is no longer skipped, so the outline is drawn on both zones.
    const apart = total(shown.map((w) => (pearl.some((p) => p.id === w.id) ? { ...w, regionId: null } : w)));
    expect(apart).toBeGreaterThan(joined);
  });
});

describe('trim', () => {
  it('takes the gap off both ends and keeps the height', () => {
    const t = trim([[0, 0, 5], [20, 0, 9]], GAP);
    expect(t[0]![0]).toBeCloseTo(GAP);
    expect(t[1]![0]).toBeCloseTo(20 - GAP);
    expect(t[0]![2]).toBeCloseTo(5 + (4 * GAP) / 20);
  });
  it('shortens the cut on a very short line instead of dropping it', () => {
    expect(trim([[0, 0, 5], [3, 0, 5]], GAP)).toHaveLength(2);
  });
});
