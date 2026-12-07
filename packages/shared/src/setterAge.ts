// How long a set has been up, as a colour step: none, then orange, then red.
// Source: the owner's account of Plastic (docs/superpowers/specs/2026-12-07-plastic-age-colours.md):
// no colour under 4 weeks, orange from 4 to 8, red at 8 and over. Silver Street's rotation is 8 weeks,
// so the steps scale to each wall's own rotation: orange from half of it, red from all of it.

export type AgeTone = 'none' | 'orange' | 'red';

/** Orange starts at this share of the rotation. Plastic's own code uses 0.8 of its threshold; the owner's account gives 0.5. */
export const AGE_ORANGE_SHARE = 0.5;

/** The tone for a set `ageDays` old on a wall that turns over every `rotationWeeks`; none when nothing is up or the wall has no rotation. */
export function ageTone(ageDays: number | null, rotationWeeks: number): AgeTone {
  if (ageDays == null || !(rotationWeeks > 0)) return 'none';
  const rotationDays = rotationWeeks * 7;
  if (ageDays >= rotationDays) return 'red';
  if (ageDays >= rotationDays * AGE_ORANGE_SHARE) return 'orange';
  return 'none';
}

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
