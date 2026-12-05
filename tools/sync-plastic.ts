// LOCAL-ONLY run of the cron's Plastic sync turn against a recorded Plastic answer (no network, no remote D1).
//   npx tsx tools/sync-plastic.ts --local --persist <state dir> [--recorded raw.json] [--reset-wall <name>] [--climbs N]
// --persist is a wrangler state folder (…/.wrangler/state/v3). Point it at a COPY: a reset banks the old set,
// and banking cannot be undone.
// --recorded is Plastic's raw answers for Silver Street, as `tools/plastic-snapshot.ts --gym sst --record-raw` writes
// them. Without it they are rebuilt from data/snapshots/sst-2026-11-22.json (the snapshot the local D1 was seeded
// from). --reset-wall then gives that wall a new Plastic wall set of N new climbs, like a reset at the gym.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GYMS } from '../packages/shared/src/gyms';
import type { Snapshot } from '../apps/worker/src/db/snapshot';
import type { Env } from '../apps/worker/src/index';
import type { PlasticGymData } from '../apps/worker/src/plastic/toSnapshot';
import { gymOnTurn, syncTurn } from '../apps/worker/src/sync/scheduled';
import { plasticIdOf, rawFromSnapshot, recordedFetch } from '../apps/worker/test/plastic-recorded';

const USAGE = 'usage: npx tsx tools/sync-plastic.ts --local --persist <state dir> [--recorded raw.json] [--reset-wall <name>] [--climbs N]';
const args = process.argv.slice(2);
const value = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const persist = value('--persist');
if (!args.includes('--local') || !persist) {
  console.error(`refusing to run without --local and --persist (this tool only touches a local D1).\n${USAGE}`);
  process.exit(1);
}
const root = fileURLToPath(new URL('../', import.meta.url));

const recorded = value('--recorded');
const raw: PlasticGymData = recorded
  ? (JSON.parse(readFileSync(recorded, 'utf8')) as PlasticGymData)
  : rawFromSnapshot(JSON.parse(readFileSync(`${root}data/snapshots/sst-2026-11-22.json`, 'utf8')) as Snapshot);

const wallName = value('--reset-wall');
if (wallName) {
  const wall = raw.wallsForGym.find((w) => w.name.trim().toLowerCase() === wallName.toLowerCase());
  if (!wall) {
    console.error(`no wall named '${wallName}'. Walls: ${raw.wallsForGym.map((w) => w.name.trim()).join(', ')}`);
    process.exit(1);
  }
  const old = raw.wallsets[wall.wall_set_id]?.climbs ?? [];
  const count = Number(value('--climbs') ?? 8);
  const stamp = Date.now();
  const newSet = `reset-${stamp}`;
  raw.wallsets[newSet] = {
    climbs: Array.from({ length: count }, (_, i) => ({
      ...old[i % Math.max(old.length, 1)]!,
      id: `reset-${stamp}-${i}`,
      grade_id: raw.grades[(i % 5) + 1]?.id ?? old[0]!.grade_id,
      date_set: new Date(stamp).toISOString(),
      stripped: false,
    })),
  };
  Object.assign(wall, { wall_set_id: newSet, current_set_date: new Date(stamp).toISOString(), current_set_count: count });
  console.log(`'${wall.name.trim()}': ${old.length} climbs -> a new wall set of ${count}`);
}

// The first sync turn at or after now that is Silver Street's.
let at = Math.ceil(Date.now() / 1_800_000) * 1_800_000;
while (gymOnTurn(at).slug !== 'sst') at += 1_800_000;

const plastic = recordedFetch({ [plasticIdOf('sst')]: raw });

// wrangler is imported late so the refusal path never starts it.
const { getPlatformProxy } = await import('wrangler');
const proxy = await getPlatformProxy<Env>({ configPath: `${root}apps/worker/wrangler.jsonc`, persist: { path: persist } });
try {
  // No GymRoom here (it lives in the worker); a page reload reads D1. The secret is a placeholder: every request
  // goes to the recorded answers above, none to Plastic.
  const room = { onSetEvent: async () => undefined };
  const env = { ...proxy.env, PLASTIC_REFRESH_TOKEN: 'recorded-run', GYM_ROOM: { idFromName: (n: string) => n, get: () => room } } as unknown as Env;
  const result = await syncTurn(env, at, { fetch: plastic.fetch, gapMs: 0, notify: async (_e, body) => console.log(`owner alert: ${body}`) });
  console.log(JSON.stringify(result));
  console.log(`requests answered from the recording: ${plastic.calls.length} (${GYMS.find((g) => g.slug === 'sst')!.name})`);
  const row = await env.DB.prepare('SELECT source, ok, summary_json FROM sync_runs ORDER BY rowid DESC LIMIT 1').first();
  console.log('latest sync_runs row:', JSON.stringify(row));
} finally {
  await proxy.dispose();
}
