// Which gym a phone's position puts the climber in: the one whose centre is within the geo radius.
import { DEFAULT_CONFIG, haversineM } from '@vekt/engine';
import { GYMS, type GymSlug } from '@vekt/shared';

export function nearestGym(fix: { lat: number; lng: number; accuracy?: number }): GymSlug | null {
  let best: { slug: GymSlug; d: number } | null = null;
  for (const gym of GYMS) {
    const d = haversineM(fix, gym);
    if (d <= DEFAULT_CONFIG.geo.radiusM && (!best || d < best.d)) best = { slug: gym.slug, d };
  }
  return best?.slug ?? null;
}
