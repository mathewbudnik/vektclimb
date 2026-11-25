// Turns captured SST floor zones (data/snapshots/*.zones.json) into UPDATE-only SQL for D1.
// Only walls.zone_json is written, so it is safe after play has started (no seed guard).
// Pure: no I/O. The CLI lives in tools/import-zones.ts.
import type { Pt } from '@vekt/geometry';
import { lit, validZone } from './snapshot';

export interface ZonesFile {
  gym: string;
  zones: Record<string, Pt[] | null>; // keyed by Plastic wall sourceId; null = no zone
}

export function buildZonesSql(file: ZonesFile): string {
  const out = Object.keys(file.zones)
    .sort()
    .map((sourceId) => {
      const zone = file.zones[sourceId];
      let json = 'NULL';
      if (zone !== null) {
        const z = validZone(zone);
        if (!z) throw new Error(`zone ${sourceId}: invalid zone polygon`);
        json = lit(JSON.stringify(z));
      }
      const gym = `(SELECT id FROM gyms WHERE slug = ${lit(file.gym)})`;
      return `UPDATE walls SET zone_json = ${json} WHERE source_id = ${lit(sourceId)} AND gym_id = ${gym};`;
    });
  return `${out.join('\n')}\n`;
}
