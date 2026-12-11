// Rope walls' calls (round 3, track R): the gym's rope read and the writes beside it. Round 2's api.ts is left as it is.
import { useQuery } from '@tanstack/react-query';
import { layoutOf, SetterRopesSchema, type AnchorLayout, type RouteFields, type SetterRopes, type WallKind, type WallRopeBody } from '@vekt/shared';
import { call } from './api';

export const ropesKey = (slug: string) => ['setter', 'ropes', slug] as const;

/** Every wall's kind and anchors, the blend group, and each rope climb's anchor and lead flag. */
export const useSetterRopes = (slug: string) =>
  useQuery({ queryKey: ropesKey(slug), queryFn: async (): Promise<SetterRopes> => SetterRopesSchema.parse(await call('GET', `/gyms/${slug}/ropes`)), retry: false });

export const kindOf = (ropes: SetterRopes | undefined, wallId: string): WallKind => ropes?.walls.find((w) => w.id === wallId)?.kind ?? 'boulder';
/** A wall's kind once the gym's rope read is in; null while it is pending or failed. */
export const kindIfKnown = (ropes: SetterRopes | undefined, wallId: string): WallKind | null => (ropes ? kindOf(ropes, wallId) : null);
/** A wall's kind, boulder until the gym's rope read says otherwise. */
export const useWallKind = (slug: string, wallId: string | undefined): WallKind => kindOf(useSetterRopes(slug).data, wallId ?? '');
export const layoutFor = (ropes: SetterRopes | undefined, wallId: string): AnchorLayout | null => layoutOf(ropes?.walls.find((w) => w.id === wallId));

export const saveWallRope = (wallId: string, b: WallRopeBody) => call('PUT', `/walls/${wallId}/rope`, b);
export const saveRopeRotation = (slug: string, staleWeeksRope: number | null, limitWeeksRope: number | null) => call('PUT', `/gyms/${slug}/rope-rotation`, { staleWeeksRope, limitWeeksRope });
export const saveRoute = (climbId: string, b: RouteFields) => call('PUT', `/climbs/${climbId}/route`, b);
export const stripAnchors = (setId: string, anchors: number[]) => call<{ stripped: number; wallStripped: boolean }>('POST', `/sets/${setId}/strip-anchors`, { anchors });
