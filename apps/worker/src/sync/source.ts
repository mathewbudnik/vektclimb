// Where a sync gets its Snapshot from. Only a recorded fixture exists for now: no network source yet.
import type { Snapshot } from '../db/snapshot';

export type SyncSource = { name: string; load: () => Promise<unknown> };

export const fixtureSource = (snapshot: Snapshot): SyncSource => ({
  name: 'plastic-fixture',
  load: async () => snapshot,
});
