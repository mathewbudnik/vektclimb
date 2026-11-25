// Turns captured SST floor lines and wall parts into UPDATE-only SQL for D1.
// Writes gyms.floor_lines_json and walls.parts_json only, so it is safe after play has started
// (no seed guard) and idempotent. Pure: no I/O. The CLI lives in tools/import-mapflow.ts.
import type { Part, Pt } from '@vekt/geometry';
import { lit, validFloorLines, validParts } from './snapshot';

export interface MapFlowInput {
  gym: string;
  floorLines: Pt[][];
  parts: Record<string, Part[] | null>; // keyed by Plastic wall sourceId; null = no parts
}

export function buildMapFlowSql(input: MapFlowInput): string {
  const floor = validFloorLines(input.floorLines);
  if (!floor) throw new Error('invalid floor lines');
  const gym = `(SELECT id FROM gyms WHERE slug = ${lit(input.gym)})`;
  const out = [`UPDATE gyms SET floor_lines_json = ${lit(JSON.stringify(floor))} WHERE slug = ${lit(input.gym)};`];
  for (const sourceId of Object.keys(input.parts).sort()) {
    const parts = input.parts[sourceId];
    let json = 'NULL';
    if (parts !== null) {
      const p = validParts(parts);
      if (!p) throw new Error(`parts ${sourceId}: invalid parts`);
      json = lit(JSON.stringify(p));
    }
    out.push(`UPDATE walls SET parts_json = ${json} WHERE source_id = ${lit(sourceId)} AND gym_id = ${gym};`);
  }
  return `${out.join('\n')}\n`;
}
