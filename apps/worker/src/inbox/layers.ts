// A gym's live layers and the points of one send at tier, as the lost-wall report needs them (inbox and feed).
import { DEFAULT_CONFIG, type GymConfig } from '@vekt/engine';
import type { LayerStateDTO } from '@vekt/shared';
import type { Env } from '../index';

/** Throws when the gym's room cannot answer; callers leave the rows they have as they were. */
export async function liveLayers(env: Env, slug: string): Promise<{ layers: Map<string, LayerStateDTO>; perSend: number; step?: number }> {
  const [gym, state] = await Promise.all([
    env.DB.prepare('SELECT config_json FROM gyms WHERE slug = ?').bind(slug).first<{ config_json: string }>(),
    env.GYM_ROOM.get(env.GYM_ROOM.idFromName(slug)).getState(slug),
  ]);
  const cfg: GymConfig = { ...DEFAULT_CONFIG, ...(JSON.parse(gym?.config_json ?? '{}') as Partial<GymConfig>) };
  return { layers: new Map(state.layers.map((l) => [l.unit, l])), perSend: cfg.points.atTier, step: cfg.handicap?.step };
}
