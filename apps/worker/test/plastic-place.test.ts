import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePoints, placeOnLayer } from '../src/plastic/place';
import type { Snapshot } from '../src/db/snapshot';
import fixture from './fixtures/plastic-sst-arch.json';

describe('placeOnLayer', () => {
  it('placed SST Arch matches the 2026-11-22 snapshot', () => {
    const snapshot = JSON.parse(readFileSync(join(__dirname, '../../../data/snapshots/sst-2026-11-22.json'), 'utf8')) as Snapshot;
    const expected = snapshot.walls.find((w) => w.name === 'Arch')!.polyline;
    const placed = parsePoints(fixture.wall.wall_map.canvas_points).map((p) => placeOnLayer(p, fixture.placement));
    expect(placed).toHaveLength(expected.length);
    const worst = Math.max(...placed.map((p, i) => Math.hypot(p[0] - expected[i]![0], p[1] - expected[i]![1])));
    expect(worst).toBeLessThanOrEqual(1.0);
  });

  it('rotates about the frame centre', () => {
    const at = { posX: 0, posY: 0, scaleX: 1, scaleY: 1, rotate: 90 };
    // (350,150) is 100 right of centre; a clockwise quarter turn (y down) puts it 100 below centre.
    expect(placeOnLayer([350, 150], at)).toEqual([251, 251]);
  });
});

describe('parsePoints', () => {
  it('parses x,y pairs and tolerates null and empty', () => {
    expect(parsePoints('1,2 3.5,4')).toEqual([[1, 2], [3.5, 4]]);
    expect(parsePoints(null)).toEqual([]);
    expect(parsePoints('')).toEqual([]);
  });
});
