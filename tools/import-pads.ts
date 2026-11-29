// Usage: npx tsx tools/import-pads.ts <gym> <pads.json>
// Prints the UPDATE for gyms.pads_json to stdout; apply it with `wrangler d1 execute vektclimb-db --file <it>`.
// The pads file is { <regionId>: { outline, lips, exterior? } }. UPDATE-only, so it is safe after play has started.
import { readFileSync } from 'node:fs';
import { buildPadsSql } from '../apps/worker/src/db/pads';

const [gym, file] = process.argv.slice(2);
if (!gym || !file) {
  console.error('usage: npx tsx tools/import-pads.ts <gym> <pads.json>');
  process.exit(1);
}
process.stdout.write(buildPadsSql(gym, JSON.parse(readFileSync(file, 'utf8'))));
