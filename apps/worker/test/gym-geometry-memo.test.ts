// The map's wall geometry (seams joined, prisms built) is worked out once per set of outlines, not on every open (D37a).
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSeedSql, type Snapshot } from '../src/db/snapshot';
import { gymBySlug, loadGymPayload } from '../src/routes/gym';
import mini from './fixtures/mini-snapshot.json';
import { d1, migratedDb } from './d1';

const calls = vi.hoisted(() => ({ joinSeams: 0, buildIsoPrism: 0 }));
vi.mock('@vekt/geometry', async (orig) => {
  const g = await orig<typeof import('@vekt/geometry')>();
  return {
    ...g,
    joinSeams: (...a: Parameters<typeof g.joinSeams>) => (calls.joinSeams++, g.joinSeams(...a)),
    buildIsoPrism: (...a: Parameters<typeof g.buildIsoPrism>) => (calls.buildIsoPrism++, g.buildIsoPrism(...a)),
  };
});

let db: DatabaseSync;
beforeEach(() => {
  db = migratedDb();
  db.exec(buildSeedSql(mini as unknown as Snapshot));
  calls.joinSeams = 0;
  calls.buildIsoPrism = 0;
});

const load = async () => loadGymPayload(d1(db), (await gymBySlug(d1(db), 'sst'))!);

describe('wall geometry memo', () => {
  it('a second open with the same outlines builds nothing, and gives the same walls', async () => {
    const first = await load();
    const built = { ...calls };
    expect(built.joinSeams).toBeGreaterThan(0);
    const second = await load();
    expect(calls).toEqual(built);
    expect(JSON.stringify(second.walls)).toBe(JSON.stringify(first.walls));
  });

  it('a moved outline is built again', async () => {
    const before = await load();
    const w = db.prepare('select id, polyline_json from walls order by display_order limit 1').get() as { id: string; polyline_json: string };
    const moved = (JSON.parse(w.polyline_json) as [number, number][]).map(([x, y]) => [x + 1, y]);
    db.prepare('update walls set polyline_json = ? where id = ?').run(JSON.stringify(moved), w.id);
    const built = calls.joinSeams;
    const after = await load();
    expect(calls.joinSeams).toBe(built + 1);
    expect(after.walls.find((x) => x.id === w.id)!.prism).not.toEqual(before.walls.find((x) => x.id === w.id)!.prism);
  });
});
