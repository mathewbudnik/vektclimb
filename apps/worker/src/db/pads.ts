// Turns a gym's traced pad floors into one UPDATE-only SQL statement for D1 (gyms.pads_json).
// Pure: no I/O, idempotent. The CLI lives in tools/import-pads.ts.
import { PadsSchema, type Pads } from '@vekt/shared';
import { lit } from './snapshot';

export function buildPadsSql(gym: string, pads: Pads): string {
  const valid = PadsSchema.parse(pads);
  return `UPDATE gyms SET pads_json = ${lit(JSON.stringify(valid))} WHERE slug = ${lit(gym)};\n`;
}
