// Gym admin's calls (setter round 3, track A): walls, the gym drawing, gym settings, set delete, roles, bulk edit, and the
// wall-name helper every setter screen uses.
import { useQuery } from '@tanstack/react-query';
import {
  AdminGymSettingsSchema,
  AdminWallsSchema,
  GymDrawingSchema,
  LiveSetChoicesSchema,
  SetterClimbSchema,
  pieceName,
  type AdminWall,
  type AdminWalls,
  type EditMany,
  type GymDrawing,
  type GymSlug,
  type LiveSetChoices,
  type SetterClimb,
} from '@vekt/shared';
import { z } from 'zod';
import { SetterError, call } from './api';

/** A wall's name as climbers say it ("Zone 21" -> "Geo 21"); stored names stay Plastic's. A label an admin gave the wall
 *  reaches the screens through the worker's reads, so this only maps a stored name to its climber name. */
export const wallLabel = (slug: string, name: string): string => pieceName(slug as GymSlug, name);

export const ADMIN_KEYS = {
  walls: (slug: string) => ['setter', 'admin', 'walls', slug] as const,
  drawing: (slug: string) => ['setter', 'admin', 'drawing', slug] as const,
  settings: (slug: string) => ['setter', 'admin', 'settings', slug] as const,
  liveSet: (wallId: string) => ['setter', 'admin', 'live-set', wallId] as const,
};

export const useAdminWalls = (slug: string, enabled = true) =>
  useQuery({
    queryKey: ADMIN_KEYS.walls(slug),
    queryFn: async (): Promise<AdminWalls> => AdminWallsSchema.parse(await call('GET', `/gyms/${slug}/admin/walls`)),
    retry: false,
    enabled,
  });

export const useGymDrawing = (slug: string, enabled = true) =>
  useQuery({
    queryKey: ADMIN_KEYS.drawing(slug),
    queryFn: async (): Promise<GymDrawing> => GymDrawingSchema.parse(await call('GET', `/gyms/${slug}/admin/drawing`)),
    retry: false,
    enabled,
  });

/** The settings as the server answers them; `owner` (may this person change the name and time zone) is missing from an
 *  older server, which reads as not the owner. */
const GymSettingsSchema = AdminGymSettingsSchema.extend({ owner: z.boolean().optional() });
export type GymSettings = z.infer<typeof GymSettingsSchema>;

export const useGymSettings = (slug: string, enabled = true) =>
  useQuery({
    queryKey: ADMIN_KEYS.settings(slug),
    queryFn: async (): Promise<GymSettings> => GymSettingsSchema.parse(await call('GET', `/gyms/${slug}/admin/settings`)),
    retry: false,
    enabled,
  });

/** A wall's set that's up and its older sets, for Change live set (admins). */
export const useLiveSetChoices = (wallId: string) =>
  useQuery({
    queryKey: ADMIN_KEYS.liveSet(wallId),
    queryFn: async (): Promise<LiveSetChoices> => LiveSetChoicesSchema.parse(await call('GET', `/walls/${wallId}/live-set`)),
    retry: false,
  });

/** A slow wall has rotation 0 and is left out of what's due; turning it off goes back to the gym's rotation. */
export const setSlowWall = (w: AdminWall, slow: boolean) => call('PUT', `/walls/${w.id}/settings`, { rotationWeeks: slow ? 0 : null, stretchSize: w.stretchSize });
export const renameWall = (wallId: string, label: string | null) => call('PUT', `/walls/${wallId}/label`, { label });
export const reorderWalls = (slug: string, ids: string[]) => call('PUT', `/gyms/${slug}/admin/walls/order`, { ids });
export const retireWall = (wallId: string, climbs: number) => call('POST', `/walls/${wallId}/retire`, { climbs });
export const restoreWall = (wallId: string) => call('POST', `/walls/${wallId}/restore`, {});
export const deleteWall = (wallId: string) => call('DELETE', `/walls/${wallId}`);
export const createWall = async (slug: string, name: string, line: [number, number][]) =>
  z.object({ id: z.string() }).parse(await call('POST', `/gyms/${slug}/admin/walls`, { name, line }));
/** Move, turn or redraw the line of a wall added in VEKT; its placed climbs go with it. */
export const saveWallLine = (wallId: string, line: [number, number][]) => call('PUT', `/walls/${wallId}/line`, { line });
export const saveGymSettings = async (slug: string, s: GymSettings) => GymSettingsSchema.parse(await call('PUT', `/gyms/${slug}/admin/settings`, s));
/** Run a Plastic gym in VEKT (owner). */
export const adoptGym = (slug: string) => call('POST', `/gyms/${slug}/adopt`, {});
/** Hand the gym back to Plastic (owner). Refused (409 `open_jobs`) while areas are open; the error's `count` is how many. */
export async function handBackGym(slug: string): Promise<void> {
  const res = await fetch(`/api/setter/gyms/${slug}/hand-back`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' });
  const json = (await res.json().catch(() => null)) as { error?: string; open?: number } | null;
  if (!res.ok) throw new SetterError(res.status, json?.error ?? `http_${res.status}`, [], undefined, json?.open);
}
/** Put an older set back up; `expectCurrent` is the set the admin was told comes down. */
export const changeLiveSet = (wallId: string, setId: string, expectCurrent: string | null) => call('POST', `/walls/${wallId}/live-set`, { setId, expectCurrent });
export const deleteSet = (setId: string, confirm: string) => call('POST', `/sets/${setId}/delete`, { confirm });
export const changeRole = (slug: string, staffId: string, role: 'admin' | 'setter') => call('PUT', `/gyms/${slug}/staff/${staffId}/role`, { role });
export const editMany = async (body: EditMany): Promise<SetterClimb[]> =>
  z.object({ climbs: z.array(SetterClimbSchema) }).parse(await call('POST', '/climbs/edit-many', body)).climbs;

/** A list with one item moved one place up (-1) or down (+1); the ends stay put. */
export function moved<T>(list: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}
