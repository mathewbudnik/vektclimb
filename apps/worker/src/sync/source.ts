// Where a sync gets its Snapshot from. The recorded fixture is here; the network source (Plastic, read on the
// cron) is plasticSource in scheduled.ts.
import type { Snapshot } from '../db/snapshot';

export type SyncSource = { name: string; load: () => Promise<unknown> };

export const fixtureSource = (snapshot: Snapshot): SyncSource => ({
  name: 'plastic-fixture',
  load: async () => snapshot,
});
