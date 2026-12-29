import { readFileSync } from 'node:fs';
import { buildFaces, wallParts } from '@vekt/geometry';
import type { GymPayload } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { dividersOf } from './dividers';
import { axisOf, pieceOf } from './wallCut';
import { edgePath } from './wallColours';

const { walls } = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;

describe('the Territory map’s walls at Silver Street', () => {
  it('a divider wherever two zones meet, each with its own id', () => {
    const d = dividersOf(walls);
    expect(d).toHaveLength(22);
    expect(new Set(d.map((x) => x.id)).size).toBe(22);
  });
  it('a cut puts the asked share of the wall’s length on each side', () => {
    for (const w of walls) {
      const axis = axisOf(w);
      const sides = buildFaces(wallParts(w), w.prism.height, { angle: 0 }, { all: true }).filter((f) => f.ends && !f.cap);
      const len = (share: number) =>
        sides.reduce((s, f) => {
          const q = pieceOf(w, f, axis.at(0), axis.at(share));
          const span = Math.hypot(f.ends![1][0] - f.ends![0][0], f.ends![1][1] - f.ends![0][1]);
          return s + (q && 'uv' in q ? (q.uv[2]! - q.uv[0]!) * span : 0);
        }, 0);
      for (const share of [0.2, 0.5, 0.8]) expect(Math.abs(len(share) / len(1) - share), `${w.name} at ${share}`).toBeLessThan(0.12);
    }
  });
  it('small bends lose their line, and an outline without them stays one drawing', () => {
    const sides = walls.flatMap((w) => buildFaces(wallParts(w), w.prism.height, { angle: 0 }));
    expect(sides.some((f) => f.soft?.length)).toBe(true);
    const sq = [[0, 0], [2, 0], [2, 2], [0, 2]] as const;
    expect(edgePath(sq)).toBe('M0.0 0.0L2.0 0.0L2.0 2.0L0.0 2.0Z');
    expect(edgePath(sq, [1])).toBe('M2.0 2.0L0.0 2.0L0.0 0.0L2.0 0.0');
  });
});
