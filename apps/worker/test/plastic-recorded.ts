// Stand-ins for Plastic's network: a fetch that answers the client's requests from recorded data, and a way to
// rebuild Plastic's raw answers from a recorded Snapshot. Used by the tests and by tools/sync-plastic.ts.
import { GYMS } from '@vekt/shared';
import type { Snapshot } from '../src/db/snapshot';
import type { Fetch } from '../src/plastic/client';
import type { PlasticGymData } from '../src/plastic/toSnapshot';

export type Recorded = {
  fetch: Fetch;
  /** One entry per request: 'refresh', or the GraphQL root field ('wallsForGym', 'wallset 12', …). */
  calls: string[];
  /** Every GraphQL document sent. */
  documents: string[];
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/**
 * `gyms` maps a Plastic gym id to its raw data. `respond` may answer a request itself (to fail one);
 * returning undefined falls through to the recorded answer.
 */
export function recordedFetch(
  gyms: Record<string, PlasticGymData>,
  respond?: (call: string) => Response | undefined,
  refresh: () => unknown = () => ({ message: 'ok', token: 'recorded-bearer' }),
): Recorded {
  const calls: string[] = [];
  const documents: string[] = [];
  const all = Object.values(gyms);
  const fetch: Fetch = async (url, init) => {
    if (url.endsWith('/api/user/refresh-token')) {
      calls.push('refresh');
      return respond?.('refresh') ?? json(refresh());
    }
    const document = (JSON.parse(String(init?.body)) as { query: string }).query;
    documents.push(document);
    const field = /^\{\s*(\w+)/.exec(document)?.[1] ?? '';
    const arg = /\((?:gym_id|id): "([^"]+)"/.exec(document)?.[1] ?? '';
    const call = field === 'wallset' ? `wallset ${arg}` : field;
    calls.push(call);
    const custom = respond?.(call);
    if (custom) return custom;
    const gym = gyms[arg] ?? all[0]!;
    if (field === 'wallsForGym') return json({ data: { wallsForGym: gym.wallsForGym } });
    if (field === 'gymMap') return json({ data: { gymMap: gym.gymMap } });
    if (field === 'circuitsForGym') return json({ data: { circuitsForGym: gym.circuits } });
    if (field === 'allGrades') return json({ data: { allGrades: gym.grades } });
    if (field === 'tags') return json({ data: { tags: gym.tags } });
    if (field === 'gradeTargets') return json({ data: { gradeTargets: [] } });
    if (field === 'wallset') {
      const set = all.map((g) => g.wallsets[arg]).find(Boolean);
      return json({ data: { wallset: set ? { id: arg, climbs: set.climbs } : null } });
    }
    return json({ errors: [{ message: `unrecorded query ${field}` }] });
  };
  return { fetch, calls, documents };
}

// With this slot placeOnLayer is the identity, so a Snapshot's own points serve as Plastic's wall-local ones.
const IDENTITY_SLOT = { posX: -1, posY: -1, scaleX: 1, scaleY: 1, rotate: 0 };
const points = (pts: readonly (readonly [number, number])[]) => pts.map((p) => `${p[0]},${p[1]}`).join(' ');

/** Plastic's raw answers that `toSnapshot` turns back into this Snapshot's walls and climbs. */
export function rawFromSnapshot(snap: Snapshot): PlasticGymData & { wallsForGym: (PlasticGymData['wallsForGym'][number] & { current_set_count: number })[] } {
  const circuitId = (c: Snapshot['climbs'][number]) => `${c.holdColor}|${c.holdColor2 ?? ''}`;
  const live = snap.climbs.filter((c) => !c.stripped);
  const setIdOf = (wallSourceId: string) => live.find((c) => c.wallSourceId === wallSourceId)?.wallSetId ?? `set-${wallSourceId}`;
  const wallsets: PlasticGymData['wallsets'] = {};
  for (const w of snap.walls) wallsets[setIdOf(w.sourceId)] = { climbs: [] };
  for (const c of live) {
    wallsets[setIdOf(c.wallSourceId)]!.climbs.push({
      id: c.sourceId,
      grade_id: /^V\d+$/.test(c.grade) ? c.grade : null,
      circuit_id: circuitId(c),
      location: `${c.pin[0]},${c.pin[1]}`,
      date_set: c.setDate,
      tag_ids: Array.isArray(c.tagIds) ? c.tagIds : [c.tagIds as unknown as string],
      wall_id: c.wallSourceId,
      stripped: false,
    });
  }
  return {
    gymMap: { layers: [{ walls: snap.walls.map((w) => ({ wall_id: w.sourceId, ...IDENTITY_SLOT })) }] },
    wallsForGym: snap.walls.map((w) => ({
      id: w.sourceId,
      name: w.name,
      climb_type_id: '1',
      wall_set_id: setIdOf(w.sourceId),
      current_set_date: w.setDate || null,
      current_set_count: wallsets[setIdOf(w.sourceId)]!.climbs.length,
      wall_map: { canvas_points: points(w.polyline) },
    })),
    wallsets,
    circuits: [...new Map(live.map((c) => [circuitId(c), { id: circuitId(c), color: c.holdColor, color_secondary: c.holdColor2 }])).values()],
    grades: [...new Set(live.map((c) => c.grade))].filter((g) => /^V\d+$/.test(g)).map((g) => ({ id: g, name: g })),
    tags: [],
  };
}

export const plasticIdOf = (slug: string): string => GYMS.find((g) => g.slug === slug)!.plasticId;
