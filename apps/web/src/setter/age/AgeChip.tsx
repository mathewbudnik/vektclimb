// How long a wall's set has been up, in the colours setters know from Plastic: nothing while it is fresh,
// orange from half the wall's target, red once its limit is reached (the same number for boulders; ropes aim
// for 12 weeks with 16 as the limit). The words carry the age too, so the chip reads without its colour.
// A slow wall (no rotation) is never coloured: it shows its age in grey words only.
import { ageStanding, ageTone, ageWords, pastAim } from '@vekt/shared';

type Props = {
  ageDays: number | null;
  rotationWeeks: number;
  /** The wall's limit when it differs from its target (ropes); the reads add it once track R lands. */
  limitWeeks?: number;
  where: 'due' | 'wall' | 'board' | 'calendar';
};

const STYLE = {
  orange: 'bg-age-orange-tint text-age-orange-text',
  red: 'bg-age-red-tint text-age-red-text',
  slow: 'bg-tile text-fg-muted',
} as const;
const DOT = { orange: 'bg-age-orange-dot', red: 'bg-age-red-dot' } as const;
const CHIP = 'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 align-middle text-caption font-semibold leading-5 tabular-nums';

export function AgeChip({ ageDays, rotationWeeks, limitWeeks = rotationWeeks, where }: Props) {
  if (ageDays == null) return null;
  const slow = !(rotationWeeks > 0);
  const tone = ageTone(ageDays, rotationWeeks, limitWeeks);
  if (!slow && tone === 'none') return null;
  // A home row already says the age and "no rotation" for a slow wall.
  if (slow && where === 'due') return null;
  const standing = slow ? 'no rotation' : ageStanding(ageDays, rotationWeeks, limitWeeks);
  const aimed = pastAim(ageDays, rotationWeeks, limitWeeks);
  const words = aimed ? `${ageWords(ageDays)}, ${standing}` : ageWords(ageDays);
  const said = `${ageWords(ageDays)}, ${standing}`;
  const look = slow ? 'slow' : (tone as 'orange' | 'red');
  if (where === 'due' && look !== 'slow') {
    // The home row already says "9 weeks up" beside it, so there the chip is only its colour dot.
    return (
      <span data-age={look} data-where={where} title={said} className="inline-flex shrink-0 items-center">
        <span aria-hidden className={`size-2.5 rounded-full ${DOT[look]}`} />
        <span className="sr-only">{said}</span>
      </span>
    );
  }
  return (
    <>
      {/* A space before the chip where the host lays it out inline (the board heading); flex hosts drop it. */}{' '}
      <span data-age={look} data-where={where} title={said} className={`${CHIP} ${STYLE[look]}`}>
        {words}
        {!aimed && <span className="sr-only">, {standing}</span>}
      </span>
    </>
  );
}
