// Which gym a phone's position puts the climber in: the one whose centre is within the geo radius.
import { DEFAULT_CONFIG, haversineM } from '@vekt/engine';
import { PLAYABLE_GYMS, type GymSlug } from '@vekt/shared';

export function nearestGym(
  fix: { lat: number; lng: number; accuracy?: number },
  gyms: readonly { slug: GymSlug; lat: number; lng: number }[] = PLAYABLE_GYMS,
): GymSlug | null {
  // A fix too vague to place the climber in one gym says nothing.
  if (fix.accuracy !== undefined && fix.accuracy > DEFAULT_CONFIG.geo.maxAccuracyCreditM) return null;
  let best: { slug: GymSlug; d: number } | null = null;
  for (const gym of gyms) {
    const d = haversineM(fix, gym);
    if (d <= DEFAULT_CONFIG.geo.radiusM && (!best || d < best.d)) best = { slug: gym.slug, d };
  }
  return best?.slug ?? null;
}
