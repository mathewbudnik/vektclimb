import type { GymPayload, GymSlug } from '@vekt/shared';
import { shownGym } from '../map/model';

/** The gym is not in the database (404): not a connection problem, so no retry and no offline notice. */
export class GymNotFoundError extends Error {}

/** Query retry rule for the gym payload: one retry for a connection problem, none for a gym that isn't there. */
export const noRetryIfMissing = (failures: number, error: Error) => !(error instanceof GymNotFoundError) && failures < 1;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (res.status === 404) throw new GymNotFoundError(`${url} → 404`);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

// Responses are validated against the shared zod schemas. The schemas load as their own
// chunk, in parallel with the request, so zod stays out of the main bundle.
const schemas = () => import('@vekt/shared');

export async function fetchGym(slug: GymSlug): Promise<GymPayload> {
  const [body, api] = await Promise.all([getJson(`/api/gyms/${slug}`), schemas()]);
  return shownGym(slug, api.GymPayloadSchema.parse(body));
}
