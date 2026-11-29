import { readFileSync } from 'node:fs';
import type { GymPayload, Pads } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { openingAngle } from './camera';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FLOOR_OUTSET, FloorZones } from './FloorZones';
import { blendStops } from './print';
import { project, viewsFor, worldAt } from './geometry';
import { toScreen, type Pt } from './model';
import { inPolygon } from './areaPlacement';
import { placeWall } from './viewWalls';

const gym = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
const angle = openingAngle('sst');
const at = project({ angle });
const HELD = [...new Set(gym.walls.map((w) => w.regionId).filter((r): r is string => r !== null))].filter((r) => r !== 'sst-r4490');

const distToEdges = ([x, y]: Pt, poly: Pt[]) => {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i]!;
    const [bx, by] = poly[(i + 1) % poly.length]!;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    best = Math.min(best, Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))));
  }
  return best;
};

describe('a held section shows its ink', () => {
  for (const size of [[390, 736], [1440, 900]] as const) {
    it(`outside its walls on a ${size[0]} px map, for every held section`, () => {
      const view = viewsFor(worldAt(gym.walls, { angle }), [size[0], size[1]], false, 0).open;
      const placed = gym.walls.map((w) => placeWall(w, { angle }));
      const faces = placed.flatMap((p) => p.faces.filter((f) => !f.hidden && f.pts.length > 2).map((f) => f.pts.map((q) => toScreen(view, q))));
      for (const region of HELD) {
        const zones = gym.walls.filter((w) => w.regionId === region && w.zone).map((w) => w.zone!.map(([x, y]) => toScreen(view, at(x, y))));
        const all = zones.flat();
        let visible = 0;
        for (let x = Math.min(...all.map((p) => p[0])) - FLOOR_OUTSET; x <= Math.max(...all.map((p) => p[0])) + FLOOR_OUTSET; x++) {
          for (let y = Math.min(...all.map((p) => p[1])) - FLOOR_OUTSET; y <= Math.max(...all.map((p) => p[1])) + FLOOR_OUTSET; y++) {
            const p: Pt = [x, y];
            const painted = zones.some((z) => inPolygon(p, z) || distToEdges(p, z) <= FLOOR_OUTSET);
            if (painted && !faces.some((f) => inPolygon(p, f))) visible++;
          }
        }
        expect(visible, region).toBeGreaterThan(0);
      }
    });
  }
});

describe('floors on the Individual Map', () => {
  const walls = [{ id: 'w', zone: [[0, 0], [10, 0], [10, 10]] as Pt[], regionId: null }];
  const html = (blank: boolean) => renderToStaticMarkup(createElement(FloorZones, { walls, emphasis: new Map(), at: (x: number, y: number): Pt => [x, y], blank }));
  it('stay paper with their faint outline: no halftone fill', () => {
    expect(html(true)).toContain('fill="none"');
    expect(html(true)).not.toContain('map-ink-');
  });
  it('keep the halftone elsewhere', () => {
    expect(html(false)).toContain('map-ink-1');
  });
});

describe('a held section floor on the Crew Map', () => {
  // Two overlapping footprints in one section: the floor must read as one shape.
  const walls = [
    { id: 'a', zone: [[0, 0], [20, 0], [20, 10], [0, 10]] as Pt[], regionId: 'r1' },
    { id: 'b', zone: [[10, 0], [30, 0], [30, 10], [10, 10]] as Pt[], regionId: 'r1' },
  ];
  const html = (fill: { ink: string; challengerInk?: string; share?: number }) =>
    renderToStaticMarkup(createElement(FloorZones, { walls, emphasis: new Map(), at: (x: number, y: number): Pt => [x, y], fills: { r1: fill } }));

  it('is one section group, with each wall marked once', () => {
    const h = html({ ink: '#FFB511' });
    expect(h.match(/data-floor-section="r1"/g)).toHaveLength(1);
    expect(h.match(/data-zone-of="a"/g)).toHaveLength(1);
    expect(h.match(/data-zone-of="b"/g)).toHaveLength(1);
  });
  it('tints once for the whole section, so overlaps never darken and no seams show', () => {
    const h = html({ ink: '#FFB511' });
    // The tint and outset are opaque inside one translucent group: no per-shape opacity to stack.
    expect(h).not.toMatch(/<polygon[^>]*(fill-opacity|stroke-opacity)/);
    expect(h).toMatch(/data-floor-tint="" opacity="0\.\d+"/);
  });
  it('a contested section blends at its share', () => {
    const h = html({ ink: '#FFB511', challengerInk: '#00838A', share: 0.8 });
    expect(h).toContain(`<stop offset="${blendStops(0.8)[0]}"`);
  });
  it('draws one outer edge from a mask, not an outline per wall', () => {
    const h = html({ ink: '#FFB511', challengerInk: '#00838A' });
    expect(h.match(/data-floor-edge/g)).toHaveLength(1);
    expect(h).toContain('mask="url(#floor-edge-r1)"');
  });
});

describe('a held section with a traced pad', () => {
  const walls = [
    { id: 'a', zone: [[0, 0], [20, 0], [20, 10], [0, 10]] as Pt[], regionId: 'r1' },
    { id: 'b', zone: [[10, 0], [30, 0], [30, 10], [10, 10]] as Pt[], regionId: 'r1' },
  ];
  const outline: Pt[] = [[-2, -2], [32, -2], [32, 12], [-2, 12]];
  const lip: Pt[] = [[0, 5], [10, 5]];
  const html = (pads?: Pads, fill: { ink: string; challengerInk?: string; share?: number } = { ink: '#FFB511' }) =>
    renderToStaticMarkup(createElement(FloorZones, { walls, emphasis: new Map(), at: (x: number, y: number): Pt => [x, y], fills: { r1: fill }, pads }));

  it('a held section with a pad fills the pad', () => {
    const h = html({ r1: { outline, lips: [lip] } });
    expect(h.match(/data-floor-pad="r1"/g)).toHaveLength(1);
    expect(h).not.toMatch(/<polygon[^>]*data-zone-of[^>]*fill="#FFB511"/);
    expect(h).not.toMatch(/data-floor-tint="" opacity="[\d.]+"><polygon[^>]*data-zone-of/);
    expect(h.match(/data-zone-of="a"/g)).toHaveLength(1);
    expect(h.match(/data-zone-of="b"/g)).toHaveLength(1);
    expect(h.match(/data-floor-lip/g)).toHaveLength(1);
    expect(h).toContain('stroke-dasharray="3.5 3"');
  });
  it('exterior strokes only, when given', () => {
    const h = html({ r1: { outline, lips: [], exterior: [[[-2, -2], [32, -2]], [[32, 12], [-2, 12]]] } });
    expect(h.match(/<polyline[^>]*data-floor-edge/g)).toHaveLength(2);
    expect(h).not.toMatch(/<polygon[^>]*data-floor-edge/);
  });
  it('strokes the closed outline without exterior', () => {
    expect(html({ r1: { outline, lips: [] } })).toMatch(/<polygon[^>]*data-floor-edge/);
  });
  it('a contested pad blends at its share', () => {
    const h = html({ r1: { outline, lips: [] } }, { ink: '#FFB511', challengerInk: '#00838A', share: 0.8 });
    expect(h).toContain(`<stop offset="${blendStops(0.8)[0]}"`);
    expect(h).toContain('fill="url(#floor-blend-r1)"');
  });
  it("no pad: today's merged footprint", () => {
    const h = html(undefined);
    expect(h).toContain('data-floor-section="r1"');
    expect(h.match(/data-floor-edge/g)).toHaveLength(1);
    expect(h).not.toContain('data-floor-pad');
    expect(html({ other: { outline, lips: [] } })).toBe(h);
  });
});
