import { buildFaces, wallParts } from '@vekt/geometry';
import { accentFor, pieceName, type GymPayload } from '@vekt/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAP, decodeWeights, encodeWeights, pathOf, place, pointsOf, rimRuns, thickness, trimRun, trimmedCap, wallTops, RESET_TOP } from './wallTops';

// The Silver Street payload the e2e specs mock.
const payload = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
const shown = payload.walls.map((w) => ({ ...w, name: pieceName('sst', w.name) }));

type P = [number, number];
const draw = (ws: number[][], pts: P[]): P[] => ws.map((w) => place(w, pts));
const area = (p: P[]) => Math.abs(p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length]![1] - p[(i + 1) % p.length]![0] * q[1], 0)) / 2;

// A strip 100 long and 4 wide, the way a thin wall's cap is cornered: along one rail, across the end, back along the other.
const strip: P[] = [[0, 0], [100, 0], [100, 4], [0, 4]];
// The same strip bent into an L: a half-plane through its end would cut the other leg as well.
const bent: P[] = [[0, 0], [60, 0], [60, 60], [56, 60], [56, 4], [0, 4]];

describe('trimmedCap', () => {
  it('cuts the listed end square across the strip', () => {
    const out = draw(trimmedCap(strip, 4, [1], 6)!, strip);
    expect(out.map((p) => p.map((v) => +v.toFixed(3)))).toEqual([[0, 0], [94, 0], [94, 4], [0, 4]]);
  });
  it('cuts both ends and leaves an unlisted end alone', () => {
    const both = draw(trimmedCap(strip, 4, [1, 3], 5)!, strip);
    expect(Math.min(...both.map((p) => p[0]))).toBeCloseTo(5);
    expect(Math.max(...both.map((p) => p[0]))).toBeCloseTo(95);
    const one = draw(trimmedCap(strip, 4, [1], 5)!, strip);
    expect(Math.min(...one.map((p) => p[0]))).toBeCloseTo(0);
  });
  it('walks round a bend, so the other leg stays whole', () => {
    // The end at the top of the up leg (edge 2: (60,60) to (56,60)).
    const out = draw(trimmedCap(bent, 6, [2], 10)!, bent);
    expect(Math.max(...out.map((p) => p[1]))).toBeCloseTo(50);
    expect(area(out)).toBeCloseTo(area(bent) - 4 * 10);
  });
  it('is the same strip whatever the turn: the corners come from weights, so a shear or a turn changes nothing', () => {
    const w = trimmedCap(bent, 6, [2], 10)!;
    const turned = bent.map(([x, y]): P => [x * 0.7 - y * 0.4, x * 0.3 + y * 0.9]);
    const [a, b] = [draw(w, bent), draw(w, turned)];
    // The turn is affine, so the cut corners are where the affine map puts them.
    a.forEach(([x, y], i) => {
      expect(b[i]![0]).toBeCloseTo(x * 0.7 - y * 0.4);
      expect(b[i]![1]).toBeCloseTo(x * 0.3 + y * 0.9);
    });
  });
  it('gives up on a strip too short to lose the cut', () => {
    expect(trimmedCap(strip, 4, [1, 3], 55)).toBeNull();
    expect(trimmedCap(strip, 4, [1], 150)).toBeNull();
  });
  it('takes two shared edges in a row as one end', () => {
    // The right end chamfered: corners 1, 2, 3 with edges 1 and 2 shared.
    const chamfer: P[] = [[0, 0], [100, 0], [104, 2], [100, 4], [0, 4]];
    const out = draw(trimmedCap(chamfer, 5, [1, 2], 6)!, chamfer);
    expect(Math.max(...out.map((p) => p[0]))).toBeCloseTo(94);
  });
  it('ignores a repeated last corner', () => {
    const closed: P[] = [...strip, strip[0]!];
    expect(draw(trimmedCap(closed, 4, [1], 6)!, closed)).toHaveLength(4);
  });
});

describe('thickness', () => {
  it('is about the width of a strip', () => {
    expect(thickness(strip)).toBeCloseTo((100 * 4) / 104, 1);
    expect(thickness([[0, 0], [10, 0], [10, 10], [0, 10]])).toBeCloseTo(5);
  });
});

describe('rim runs', () => {
  it('is one closed run with no shared edge', () => {
    expect(rimRuns(4, [])).toEqual({ runs: [[0, 1, 2, 3]], closed: true });
  });
  it('leaves out the shared edges and keeps the rest in order', () => {
    // A hexagon sharing edge 2 (corner 2 to 3): one run, from corner 3 round to corner 2.
    expect(rimRuns(6, [2])).toEqual({ runs: [[3, 4, 5, 0, 1, 2]], closed: false });
    // Sharing edges 1 and 4: two runs.
    expect(rimRuns(6, [1, 4])).toEqual({ runs: [[5, 0, 1], [2, 3, 4]], closed: false });
  });
});

describe('trimRun', () => {
  const sq: P[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
  it('cuts both ends of a run, round its corners', () => {
    const out = draw(trimRun(sq, 4, [0, 1, 2], 2)!, sq);
    expect(out).toEqual([[2, 0], [10, 0], [10, 8]]);
  });
  it('gives nothing when the run is shorter than the two cuts', () => {
    expect(trimRun(sq, 4, [0, 1], 5)).toBeNull();
  });
});

describe('weights', () => {
  it('round-trip through their attribute', () => {
    const w = trimmedCap(bent, 6, [2], 10)!;
    expect(decodeWeights(encodeWeights(w), 6).map((r) => r.map((v) => +v.toFixed(3)))).toEqual(w.map((r) => r.map((v) => +v.toFixed(3))));
  });
  it('write the same points and path from the corners as drawn', () => {
    const w = trimmedCap(strip, 4, [1], 6)!;
    expect(pointsOf(w, strip)).toBe('0.0,0.0 94.0,0.0 94.0,4.0 0.0,4.0');
    expect(pathOf([trimRun(strip, 4, [0, 1], 6)!], false, strip)).toBe('M6.0 0.0L94.0 0.0');
  });
});

describe('wallTops at Silver Street', () => {
  const tops = wallTops('sst', shown);

  it('gives every wall its family colour, medium strength', () => {
    expect(tops.size).toBe(payload.walls.length);
    const by = (name: string) => tops.get(shown.find((w) => w.name === name)!.id)!;
    expect(by('Hummingbird 6').colour).toBe(accentFor('sky', 'medium'));
    expect(by('Comp Wall 13').colour).toBe(accentFor('turquoise', 'medium'));
    expect(by('Pearl Portside').colour).toBe(accentFor('pearl', 'medium'));
  });

  it('colours every part of a wall, ribs included', () => {
    for (const w of payload.walls) expect(tops.get(w.id)!.parts, w.name).toHaveLength(wallParts(w).length);
    const arch = tops.get(shown.find((w) => w.name === 'Arch')!.id)!;
    expect(arch.parts.filter((p) => p.kind === 'rib')).toHaveLength(2);
  });

  it('takes the thin walls whole and gives the low island (Pearl) a rim', () => {
    const kind = (name: string) => tops.get(shown.find((w) => w.name === name)!.id)!.parts[0]!;
    expect(kind('Pearl Portside')).toMatchObject({ kind: 'block', thin: false });
    expect(kind('Pearl Starboard')).toMatchObject({ kind: 'block', thin: false });
    expect(kind('Comp Wall 17')).toMatchObject({ kind: 'block', thin: true });
  });

  it('finds the edge each zone shares with its neighbour', () => {
    const pearl = tops.get(shown.find((w) => w.name === 'Pearl Portside')!.id)!.parts[0]!;
    expect(pearl.kind === 'block' && pearl.shared).toHaveLength(1);
    // A zone in the middle of a run shares both its ends.
    const mid = tops.get(shown.find((w) => w.name === 'Comp Wall 17')!.id)!.parts[0]!;
    expect(mid.kind === 'block' && mid.shared).toHaveLength(2);
  });

  it('leaves a gym with no colour families without tops', () => {
    expect(wallTops('memorial', payload.walls).size).toBe(0);
  });

  it('trims every thin wall by the gap at every turn of the map, and keeps most of it', () => {
    for (const angle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 0.3]) {
      for (const w of shown) {
        const top = tops.get(w.id)!;
        const faces = buildFaces(wallParts(w), w.prism.height, { angle });
        faces.forEach((f) => {
          const part = top.parts[Number.parseInt(f.key.split('.')[0]!, 10)];
          if (!f.cap || f.floor || !part || part.kind !== 'block' || !part.thin || part.shared.length === 0) return;
          const cut = trimmedCap(f.pts, part.n, part.shared, GAP / 2);
          // Shared ends are cut (3 px or so each, well under the wall), the rest of the cap stays.
          expect(cut, `${w.name} at ${angle}`).not.toBeNull();
          const kept = area(draw(cut!, f.pts.slice(0, part.n) as P[])) / area(f.pts.slice(0, part.n) as P[]);
          expect(kept, `${w.name} at ${angle}`).toBeGreaterThan(0.4);
          expect(kept, `${w.name} at ${angle}`).toBeLessThan(1);
        });
      }
    }
  });
});

describe('a zone being reset', () => {
  it('keeps a quiet grey top, not its wall colour', () => {
    const z11 = payload.walls.find((w) => w.name === 'Zone 11')!;
    const walls = payload.walls.map((w) => (w.id === z11.id ? { ...w, setStatus: 'stripped' as const } : w));
    const tops = wallTops('sst', walls);
    expect(tops.get(z11.id)!.colour).toBe(RESET_TOP);
    expect(tops.get(z11.id)!.colour).not.toBe(wallTops('sst', payload.walls).get(z11.id)!.colour);
  });
});
