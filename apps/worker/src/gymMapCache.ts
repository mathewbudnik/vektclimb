// The climber map's shared part (the same for every viewer), kept 30 s in this data centre's cache (D37a).
// Only that data object is stored, never a Response with a viewer's headers. A TTL bounds staleness everywhere;
// a delete after a write only reaches the data centre that ran it, so the person who acted sees it at once.
import type { Env } from './index';

export const GYM_MAP_TTL_S = 30;
/** Bump when the cached object's shape changes, so new code never reads an older build's entry (GIT_SHA is unset at deploy today). */
const SHAPE = 1;

const key = (env: Pick<Env, 'GIT_SHA'>, slug: string) => `https://gym-map.vekt.internal/${encodeURIComponent(slug)}?b=${env.GIT_SHA ?? 'dev'}.${SHAPE}`;

/** The cache, or null where there is none (plain Node tests). */
async function open(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open('gym-map');
  } catch {
    return null;
  }
}

export async function readGymMap<T>(env: Pick<Env, 'GIT_SHA'>, slug: string): Promise<T | null> {
  const cache = await open();
  if (!cache) return null;
  try {
    const hit = await cache.match(key(env, slug));
    return hit ? ((await hit.json()) as T) : null;
  } catch (err) {
    console.warn(`gym map cache unreadable for ${slug}`, err);
    return null;
  }
}

export async function keepGymMap(env: Pick<Env, 'GIT_SHA'>, slug: string, value: unknown): Promise<void> {
  const cache = await open();
  if (!cache) return;
  const res = new Response(JSON.stringify(value), {
    headers: { 'content-type': 'application/json', 'cache-control': `max-age=${GYM_MAP_TTL_S}` },
  });
  await cache.put(key(env, slug), res).catch((err) => console.warn(`gym map cache not kept for ${slug}`, err));
}

/** Drops one gym's shared map in this data centre, so whoever just changed it sees the change at once. */
export async function forgetGymMap(env: Pick<Env, 'GIT_SHA'>, slug: string): Promise<void> {
  const cache = await open();
  if (!cache) return;
  await cache.delete(key(env, slug)).catch((err) => console.warn(`gym map cache not dropped for ${slug}`, err));
}

/** As forgetGymMap, for every gym: for writes that don't name their gym (a set or climb publish). */
export async function forgetGymMaps(env: Pick<Env, 'GIT_SHA' | 'DB'>): Promise<void> {
  if (!(await open())) return;
  const { results } = await env.DB.prepare('SELECT slug FROM gyms').all<{ slug: string }>();
  await Promise.all(results.map((g) => forgetGymMap(env, g.slug)));
}
