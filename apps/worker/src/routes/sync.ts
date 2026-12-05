// The owner's view of the Plastic sync: each gym's last check and its recent runs.
import { Hono } from 'hono';
import { GYMS } from '@vekt/shared';
import { requireOwner } from '../auth';
import type { Env } from '../index';
import { sourceName, syncStateKey, type GymSyncState } from '../sync/scheduled';

export const adminSyncRoutes = new Hono<{ Bindings: Env }>();

adminSyncRoutes.get('/', async (c) => {
  await requireOwner(c);
  c.header('Cache-Control', 'no-store');
  const gyms = await Promise.all(
    GYMS.map(async (g) => {
      const state = JSON.parse((await c.env.BLOBS.get(syncStateKey(g.slug))) ?? '{}') as GymSyncState;
      const { results } = await c.env.DB
        .prepare('SELECT started_at, ok, summary_json FROM sync_runs WHERE source = ? ORDER BY started_at DESC LIMIT 5')
        .bind(sourceName(g.slug))
        .all<{ started_at: number; ok: number; summary_json: string }>();
      return {
        slug: g.slug,
        checkedAt: state.checkedAt ?? null,
        fullAt: state.fullAt ?? null,
        failingSince: state.failingSince ?? null,
        lastError: state.lastError ?? null,
        runs: results.map((r) => ({ at: r.started_at, ok: r.ok === 1, summary: JSON.parse(r.summary_json) as unknown })),
      };
    }),
  );
  return c.json({ enabled: Boolean(c.env.PLASTIC_REFRESH_TOKEN), gyms });
});
