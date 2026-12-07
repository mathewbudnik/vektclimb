// How long a set has been up, as a colour step: none, then orange, then red.
// Source: the owner's account of Plastic (docs/superpowers/specs/2026-12-07-plastic-age-colours.md):
// no colour under 4 weeks, orange from 4 to 8, red at 8 and over. Silver Street's rotation is 8 weeks,
// so the steps scale to each wall's own rotation: orange from half of it, red from all of it.
// Turnover (owner, 2026-12-07): boulders 8 weeks; ropes "ideally less than 12, but 16 weeks is like the upper
// limit". So a wall has a target and a limit (equal for boulders): orange from half the target, red at the limit.

export type AgeTone = 'none' | 'orange' | 'red';

/** Orange starts at this share of the target. Plastic's own code uses 0.8 of its threshold; the owner's account gives 0.5. */
export const AGE_ORANGE_SHARE = 0.5;

/**
 * The tone for a set `ageDays` old on a wall that should turn over within `targetWeeks` and must by `limitWeeks`
 * (the same for boulders): none under half the target, orange from there, red at the limit. None when nothing
 * is up or the wall has no rotation (a slow wall).
 */
export function ageTone(ageDays: number | null, targetWeeks: number, limitWeeks = targetWeeks): AgeTone {
  if (ageDays == null || !(targetWeeks > 0)) return 'none';
  if (ageDays >= Math.max(limitWeeks, targetWeeks) * 7) return 'red';
  if (ageDays >= targetWeeks * 7 * AGE_ORANGE_SHARE) return 'orange';
  return 'none';
}

/**
 * Where a coloured set stands, in words: "past its 8-week rotation" or "over half its 8-week rotation" when the
 * target and the limit are one number; "over half the 12-week aim", "past the 12-week aim" or "past the 16-week
 * limit" when they differ (ropes). Null when there is no colour.
 */
export function ageStanding(ageDays: number | null, targetWeeks: number, limitWeeks = targetWeeks): string | null {
  const tone = ageTone(ageDays, targetWeeks, limitWeeks);
  if (ageDays == null || tone === 'none') return null;
  if (limitWeeks <= targetWeeks) return tone === 'red' ? `past its ${targetWeeks}-week rotation` : `over half its ${targetWeeks}-week rotation`;
  if (tone === 'red') return `past the ${limitWeeks}-week limit`;
  return ageDays >= targetWeeks * 7 ? `past the ${targetWeeks}-week aim` : `over half the ${targetWeeks}-week aim`;
}

/** True when a set is past its aim but not at its limit (ropes): then the chip's own words say so. */
export const pastAim = (ageDays: number | null, targetWeeks: number, limitWeeks = targetWeeks): boolean =>
  ageDays != null && targetWeeks > 0 && limitWeeks > targetWeeks && ageDays >= targetWeeks * 7 && ageDays < limitWeeks * 7;

/** The CSS colour tokens for each step (defined for light and dark in apps/web/src/styles/tokens.css). */
export const AGE_TONE_TOKENS: Record<Exclude<AgeTone, 'none'>, { text: string; tint: string }> = {
  orange: { text: '--age-orange-text', tint: '--age-orange-tint' },
  red: { text: '--age-red-text', tint: '--age-red-tint' },
};

/** The age in words: "5 weeks up", or days under two weeks ("9 days up"), so the chip reads without its colour. */
export function ageWords(ageDays: number): string {
  if (ageDays < 14) return `${ageDays} ${ageDays === 1 ? 'day' : 'days'} up`;
  return `${Math.floor(ageDays / 7)} weeks up`;
}
