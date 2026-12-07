// How long a wall's set has been up, in the colours setters know from Plastic: nothing while it is fresh,
// orange from half the wall's rotation, red once the rotation is reached. The words carry the age too,
// so the chip reads without its colour.
import { ageTone, ageWords } from '@vekt/shared';

type Props = { ageDays: number | null; rotationWeeks: number; where: 'due' | 'wall' | 'board' | 'calendar' };

const STYLE = {
  orange: 'bg-age-orange-tint text-age-orange-text',
  red: 'bg-age-red-tint text-age-red-text',
} as const;
const DOT = { orange: 'bg-age-orange-dot', red: 'bg-age-red-dot' } as const;

export function AgeChip({ ageDays, rotationWeeks, where }: Props) {
  const tone = ageTone(ageDays, rotationWeeks);
  if (ageDays == null || tone === 'none') return null;
  const past = tone === 'red' ? `past its ${rotationWeeks}-week rotation` : `over half its ${rotationWeeks}-week rotation`;
  if (where === 'due') {
    // A What's due row already says "N days up" under the wall name and holds the due label and an Edit button,
    // so on a phone the chip shrinks to its colour dot to leave the name room; from 640 px it is the full chip.
    return (
      <span data-age={tone} data-where={where} title={`${ageWords(ageDays)}, ${past}`} className="inline-flex shrink-0 items-center">
        <span aria-hidden className={`size-2.5 rounded-full sm:hidden ${DOT[tone]}`} />
        <span aria-hidden className={`hidden whitespace-nowrap rounded-full px-2 text-[12px] font-semibold leading-5 tabular-nums sm:inline-flex ${STYLE[tone]}`}>{ageWords(ageDays)}</span>
        <span className="sr-only">
          {ageWords(ageDays)}, {past}
        </span>
      </span>
    );
  }
  return (
    <>
      {/* A space before the chip where the host lays it out inline (the board heading, the calendar's due list); flex hosts drop it. */}{' '}
      <span
        data-age={tone}
        data-where={where}
        title={`${ageWords(ageDays)}, ${past}`}
        className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 align-middle text-[12px] font-semibold leading-5 tabular-nums ${STYLE[tone]}`}
      >
        {ageWords(ageDays)}
        <span className="sr-only">, {past}</span>
      </span>
    </>
  );
}
