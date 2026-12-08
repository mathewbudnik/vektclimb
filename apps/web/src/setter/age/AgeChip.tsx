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
const CHIP = 'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 align-middle text-[12px] font-semibold leading-5 tabular-nums';

export function AgeChip({ ageDays, rotationWeeks, limitWeeks = rotationWeeks, where }: Props) {
  if (ageDays == null) return null;
  const slow = !(rotationWeeks > 0);
  const tone = ageTone(ageDays, rotationWeeks, limitWeeks);
  if (!slow && tone === 'none') return null;
  // A What's due row already says "N days up" under the wall name and "No rotation" for a slow wall.
  if (slow && where === 'due') return null;
  const standing = slow ? 'no rotation' : ageStanding(ageDays, rotationWeeks, limitWeeks);
  const aimed = pastAim(ageDays, rotationWeeks, limitWeeks);
  const words = aimed ? `${ageWords(ageDays)}, ${standing}` : ageWords(ageDays);
  const said = `${ageWords(ageDays)}, ${standing}`;
  const look = slow ? 'slow' : (tone as 'orange' | 'red');
  if (where === 'due' && look !== 'slow') {
    // The row also holds the due label and an Edit button, so on a phone the chip shrinks to its colour dot to
    // leave the wall name room; from 640 px it is the full chip.
    return (
      <span data-age={look} data-where={where} title={said} className="inline-flex shrink-0 items-center">
        <span aria-hidden className={`size-2.5 rounded-full sm:hidden ${DOT[look]}`} />
        {/* `hidden` on its own wrapper: on the chip itself CHIP's inline-flex wins and the chip showed on phones too */}
        <span aria-hidden className="hidden sm:inline-flex">
          <span className={`${CHIP} ${STYLE[look]}`}>{words}</span>
        </span>
        <span className="sr-only">{said}</span>
      </span>
    );
  }
  return (
    <>
      {/* A space before the chip where the host lays it out inline (the board heading, the calendar's due list); flex hosts drop it. */}{' '}
      <span data-age={look} data-where={where} title={said} className={`${CHIP} ${STYLE[look]}`}>
        {words}
        {!aimed && <span className="sr-only">, {standing}</span>}
      </span>
    </>
  );
}
