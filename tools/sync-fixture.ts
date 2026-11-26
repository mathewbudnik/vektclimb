// LOCAL-ONLY check for the Plastic sync core. Loads the recorded SST snapshot, replaces one wall's climbs with N
// fresh fake ones dated today, and runs runSync against the LOCAL D1 (apps/worker/.wrangler/state), the same
// state `wrangler dev --local` uses. No network source, no remote D1, no Plastic.
//   npx tsx tools/sync-fixture.ts --local --reset-wall Arch --climbs 8
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Snapshot } from '../apps/worker/src/db/snapshot';
import type { Env } from '../apps/worker/src/index';
import { runSync } from '../apps/worker/src/sync/apply';
import { fixtureSource } from '../apps/worker/src/sync/source';

const USAGE = 'usage: npx tsx tools/sync-fixture.ts --local --reset-wall <wall name> [--climbs N] [--snapshot file]';
const args = process.argv.slice(2);
const flag = (name: string) => args.indexOf(name);
const value = (name: string) => (flag(name) >= 0 ? args[flag(name) + 1] : undefined);

if (flag('--help') >= 0 || flag('-h') >= 0) {
  console.log(`${USAGE}\nLocal D1 only: refuses to run without --local. Replaces the named wall's climbs with N fake ones dated today.`);
  process.exit(0);
}
if (flag('--local') < 0) {
  console.error(`refusing to run without --local (this tool only touches the local D1).\n${USAGE}`);
  process.exit(1);
}
const wallName = value('--reset-wall');
if (!wallName) {
  console.error(USAGE);
  process.exit(1);
}
const count = Number(value('--climbs') ?? 8);
if (!Number.isInteger(count) || count < 1) {
  console.error('--climbs must be a positive integer');
  process.exit(1);
}

const root = fileURLToPath(new URL('../', import.meta.url));
const snapFile = value('--snapshot') ?? `${root}data/snapshots/sst-2026-11-22.json`;
const snap = JSON.parse(readFileSync(snapFile, 'utf8')) as Snapshot;
const wall = snap.walls.find((w) => w.name.toLowerCase() === wallName.toLowerCase());
if (!wall) {
  console.error(`no wall named '${wallName}'. Walls: ${snap.walls.map((w) => w.name).join(', ')}`);
  process.exit(1);
}

const at = Date.now();
const old = snap.climbs.filter((c) => c.wallSourceId === wall.sourceId);
const template = old.find((c) => !c.stripped) ?? old[0];
if (!template) {
  console.error(`wall '${wall.name}' has no climbs in the snapshot to copy pins from`);
  process.exit(1);
}
const fakes = Array.from({ length: count }, (_, i): Snapshot['climbs'][number] => ({
  ...template,
  sourceId: `fixture-${at}-${i}`,
  grade: `V${(i % 5) + 1}`,
  consensus: null,
  pin: old[i % old.length]!.pin,
  setDate: new Date(at).toISOString(),
  ascentCount: 0,
  tagIds: [],
  stripped: false,
}));
const incoming: Snapshot = { ...snap, climbs: [...snap.climbs.filter((c) => c.wallSourceId !== wall.sourceId), ...fakes] };

// wrangler is imported late so --help and the refusal path never start it.
const { getPlatformProxy } = await import('wrangler');
const proxy = await getPlatformProxy<Env>({
  configPath: `${root}apps/worker/wrangler.jsonc`,
  persist: { path: `${root}apps/worker/.wrangler/state/v3` },
});
try {
  // The proxy has no GymRoom Durable Object (it lives in the worker, not here). notifyRoom would only log an
  // error, so give it a no-op room: the local check does not need the live map pushed, a page reload reads D1.
  const room = { onSetEvent: async () => undefined };
  const env = { ...proxy.env, GYM_ROOM: { idFromName: (n: string) => n, get: () => room } } as unknown as Env;
  const summary = await runSync(env, fixtureSource(incoming), at);
  console.log(`wall '${wall.name}': ${old.length} snapshot climbs -> ${count} fresh`);
  console.log(JSON.stringify(summary));
} finally {
  await proxy.dispose();
}
