// The cron's Plastic sync. Each run is one gym's turn, in rotation. A turn asks Plastic for the gym's wall list
// (one request) and does a full read only when that list changed, a wall was seen empty last turn, or the last
// full read is old. Without the PLASTIC_REFRESH_TOKEN secret it does nothing.
import { GYMS, type GymInfo } from '@vekt/shared';
import { ownerEmails } from '../auth';
import type { Env } from '../index';
import { fetchGradeTargets, fetchGymData, fetchWalls, PlasticError, plasticQuery, wallsFingerprint, type Fetch, type Query } from '../plastic/client';
import { toSnapshot, type PlasticGymData } from '../plastic/toSnapshot';
import { apnsConfig, sendApns } from '../push/apns';
import { sendPush, type PushSub } from '../push/webpush';
import { PENDING_STRIPS_KEY, recordRun, RUN_IN_VEKT, runSync } from './apply';
import { readTargets } from '../setter/targets';
import { forgetBearer, PlasticAuthBlocked, plasticBearer } from './plasticAuth';
import type { SyncSource } from './source';

const MINUTE = 60_000;
/** Must match SYNC_CRON: one turn per run. */
const TURN_MS = 30 * MINUTE;
export const SYNC_CRON = '5,35 * * * *';
/** A full read at least this often, in case an edit does not show in the wall list. */
const FULL_READ_EVERY_MS = 6 * 60 * MINUTE;
/** A gym whose turns have failed or frozen for this long (two turns in a row) alerts the owner. */
const ALERT_AFTER_MS = GYMS.length * TURN_MS;

export type GymSyncState = {
  fingerprint?: string;
  /** Last full read that applied. */
  fullAt?: number;
  /** Last turn that reached Plastic and found the data sound. */
  checkedAt?: number;
  failingSince?: number;
  lastError?: string;
  alerted?: boolean;
};
export const syncStateKey = (slug: string) => `sync/${slug}/state`;
export const sourceName = (slug: string) => `plastic:${slug}`;

export type TurnOutcome = 'off' | 'vekt' | 'not-seeded' | 'unchanged' | 'synced' | 'frozen' | 'failed';
export type Notify = (env: Env, body: string, at: number) => Promise<void>;
export type TurnOptions = { fetch?: Fetch; gapMs?: number; notify?: Notify };

export const gymOnTurn = (at: number): GymInfo => GYMS[Math.floor(at / TURN_MS) % GYMS.length]!;

/** A full read of one gym as a sync source. Any failed request throws, so a partial read is never applied. */
export const plasticSource = (gym: GymInfo, load: () => Promise<Parameters<typeof toSnapshot>[0]>, at: number): SyncSource => ({
  name: sourceName(gym.slug),
  load: async () => toSnapshot(await load(), gym.slug, new Date(at).toISOString()),
});

/** One push to each of the owner's devices. Quietly does nothing when there is no owner list or no device. */
export const notifyOwner: Notify = async (env, body, at) => {
  const emails = [...ownerEmails(env)];
  if (emails.length === 0) return;
  const owners = `lower(u.email) IN (${emails.map(() => '?').join(', ')})`;
  const { results } = await env.DB
    .prepare(`SELECT s.endpoint, s.p256dh, s.auth FROM push_subscriptions s JOIN user u ON u.id = s.user_id WHERE ${owners}`)
    .bind(...emails)
    .all<PushSub>();
  const natives = apnsConfig(env)
    ? (
        await env.DB
          .prepare(`SELECT n.token FROM native_push_tokens n JOIN user u ON u.id = n.player_id WHERE ${owners}`)
          .bind(...emails)
          .all<{ token: string }>()
      ).results
    : [];
  const payload = { title: 'VEKT sync', body, url: '/', tag: 'sync-health' };
  await Promise.all([...results.map((d) => sendPush(env, d, payload, at)), ...natives.map((n) => sendApns(env, n.token, payload, at))]);
};

/**
 * Copies Plastic's grade targets into VEKT's gym targets, once: only while VEKT has none (null, or no weight above 0).
 * Plastic's grade ids map to V numbers by the grade's name. A failed read is logged and skipped, never thrown.
 */
async function fillGymTargets(env: Env, query: Query, gym: GymInfo, grades: PlasticGymData['grades']): Promise<void> {
  try {
    const row = await env.DB
      .prepare('SELECT g.id AS id, sg.grade_targets_json AS json FROM gyms g LEFT JOIN setter_gyms sg ON sg.gym_id = g.id WHERE g.slug = ?')
      .bind(gym.slug)
      .first<{ id: string; json: string | null }>();
    if (!row) return;
    const have = readTargets(row.json);
    if (have && Object.values(have).some((w) => w > 0)) return;
    const nameOf = new Map(grades.map((g) => [String(g.id), g.name]));
    const targets: Record<string, number> = {};
    for (const t of await fetchGradeTargets(query, gym)) {
      const v = /^V(\d+)$/i.exec((nameOf.get(String(t.grade_id)) ?? '').trim())?.[1];
      const count = Math.min(99, Math.floor(Number(t.target)));
      if (v === undefined || Number(v) > 17 || !(count > 0)) continue;
      const key = String(Number(v));
      targets[key] = Math.max(targets[key] ?? 0, count); // repeated rows for one V grade: the largest, never the sum
    }
    if (Object.keys(targets).length === 0) return;
    await env.DB
      .prepare(
        `INSERT INTO setter_gyms (gym_id, grade_targets_json) VALUES (?, ?)
         ON CONFLICT (gym_id) DO UPDATE SET grade_targets_json = excluded.grade_targets_json
         WHERE setter_gyms.grade_targets_json IS NULL OR setter_gyms.grade_targets_json = ? OR setter_gyms.grade_targets_json = ?`,
      )
      .bind(row.id, JSON.stringify(targets), row.json ?? '', '{}')
      .run();
  } catch (e) {
    console.error(`plastic gym targets skipped for ${gym.slug}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function syncTurn(env: Env, at: number, opts: TurnOptions = {}): Promise<{ slug: string; outcome: TurnOutcome }> {
  const gym = gymOnTurn(at);
  const slug = gym.slug;
  if (!env.PLASTIC_REFRESH_TOKEN) return { slug, outcome: 'off' };
  // A gym its setters run in VEKT (the setter app) is never read from Plastic again.
  const vekt = await env.DB
    .prepare('SELECT 1 AS x FROM setter_gyms sg JOIN gyms g ON g.id = sg.gym_id WHERE g.slug = ? AND sg.run_by_vekt = 1')
    .bind(slug)
    .first();
  if (vekt) return { slug, outcome: 'vekt' };
  const seeded = await env.DB
    .prepare('SELECT 1 AS x FROM walls w JOIN gyms g ON g.id = w.gym_id WHERE g.slug = ? AND w.source_id IS NOT NULL LIMIT 1')
    .bind(slug)
    .first();
  if (!seeded) return { slug, outcome: 'not-seeded' };

  const f = opts.fetch ?? ((input, init) => fetch(input, init));
  const state = JSON.parse((await env.BLOBS.get(syncStateKey(slug))) ?? '{}') as GymSyncState;
  let outcome: TurnOutcome;
  let error: string | undefined;
  let recorded = false;
  try {
    const query = plasticQuery(f, await plasticBearer(env, f, at), opts.gapMs);
    const walls = await fetchWalls(query, gym);
    const fingerprint = wallsFingerprint(gym, walls);
    const pendingStrip = (await env.BLOBS.get(PENDING_STRIPS_KEY(slug))) !== null;
    if (fingerprint === state.fingerprint && !pendingStrip && at - (state.fullAt ?? 0) < FULL_READ_EVERY_MS) {
      outcome = 'unchanged';
    } else {
      recorded = true; // runSync writes the sync_runs row, on success and on failure
      let grades: PlasticGymData['grades'] = [];
      const summary = await runSync(
        env,
        plasticSource(gym, async () => {
          const data = await fetchGymData(query, gym, walls);
          grades = data.grades;
          return data;
        }, at),
        at,
      );
      // adopted while Plastic was being read: nothing was written, and the gym is VEKT's from here on
      if (summary.frozen && summary.reason === RUN_IN_VEKT) return { slug, outcome: 'vekt' };
      if (summary.frozen) {
        outcome = 'frozen';
        error = summary.reason;
      } else {
        outcome = 'synced';
        state.fingerprint = fingerprint;
        state.fullAt = at;
        await fillGymTargets(env, query, gym, grades);
      }
    }
  } catch (e) {
    outcome = 'failed';
    error = e instanceof Error ? e.message : String(e);
    if (e instanceof PlasticError && e.status === 401) await forgetBearer(env);
    // A blocked sign-in already has its row from the turn that was rejected.
    if (!recorded && !(e instanceof PlasticAuthBlocked)) await recordRun(env.DB, sourceName(slug), at, false, { error });
    console.error(`plastic sync failed for ${slug}: ${error}`);
  }

  if (outcome === 'unchanged' || outcome === 'synced') {
    if (state.alerted) await (opts.notify ?? notifyOwner)(env, `${gym.name}: set sync is working again.`, at);
    delete state.failingSince;
    delete state.lastError;
    delete state.alerted;
    state.checkedAt = at;
  } else {
    state.failingSince ??= at;
    state.lastError = error;
    if (!state.alerted && at - state.failingSince >= ALERT_AFTER_MS) {
      await (opts.notify ?? notifyOwner)(env, `${gym.name}: set sync is ${outcome === 'frozen' ? 'frozen' : 'failing'}. ${error ?? ''}`.trim(), at);
      state.alerted = true;
    }
  }
  await env.BLOBS.put(syncStateKey(slug), JSON.stringify(state));
  return { slug, outcome };
}
