// A climb's grade in a small squircle filled with its hold colour (owner, 2026-12-10). The grade is black or white,
// whichever reads better on the hold; a faint inset edge keeps white holds visible on white and black holds on dark.
// A two-colour climb gets a corner of its second colour.
import { contrast } from '../styles/palette';

const HEX = /^#[0-9a-f]{6}$/i;
const DARK_INK = '#16141C';
const LIGHT_INK = '#FFFFFF';

/** The grade's colour on a hold colour: the darker or the lighter ink, whichever has more contrast. */
export const gradeInk = (hold: string): string => (!HEX.test(hold) || contrast(hold, DARK_INK) >= contrast(hold, LIGHT_INK) ? DARK_INK : LIGHT_INK);

export function GradeSquircle({ grade, hold, hold2 = null, className = '' }: { grade: string; hold: string; hold2?: string | null; className?: string }) {
  const known = HEX.test(hold);
  const second = hold2 && HEX.test(hold2) && hold2.toLowerCase() !== hold.toLowerCase() ? hold2 : null;
  const background = !known ? undefined : second ? `linear-gradient(135deg, ${hold} 0 62%, ${second} 62%)` : hold;
  return (
    <span
      data-hold-dot
      data-grade-squircle
      className={`inline-grid h-7 min-w-[38px] shrink-0 place-items-center rounded-[9px] px-1.5 text-[14px] leading-none font-semibold tabular-nums ring-1 ring-fg/20 ring-inset ${known ? '' : 'bg-tile text-fg'} ${className}`}
      style={known ? { background, color: gradeInk(hold) } : undefined}
    >
      {grade || 'V?'}
    </span>
  );
}
