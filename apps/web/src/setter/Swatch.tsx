// A colour's dot: split in two for a two-colour hold. Shared by the wall screen, the board, the count grid and the reports.
// Every hold colour here is the map's paint (packages/shared/src/holdColours.ts), never the gym's raw hex.
import { gradeLabelOf, holdFill, holdLook, type SetterColor, type WallKind } from '@vekt/shared';

type Paint = Pick<SetterColor, 'name' | 'hex' | 'hex2'>;

export function Swatch({ color, small = false }: { color: Paint | undefined; small?: boolean }) {
  const fill = color ? holdFill(color.hex, color.hex2) : null;
  return (
    <span
      className={`inline-block shrink-0 rounded-full border border-hair-strong ${small ? 'size-3.5' : 'size-5'}`}
      style={{ background: fill ?? 'transparent', borderColor: fill ? holdLook(color!.hex).edge : undefined }}
      aria-label={color?.name ?? 'No colour'}
      role="img"
    />
  );
}

// The climber map's mark (map/ClimbRows.tsx): a rounded tile 1.55 times as wide as it is tall, corners at a third of its
// height. Owner 2026-12-15: the setter side's circles did not match the map's colours.
const MARK_SIZE = { xs: 'h-5 min-w-[31px] rounded-[7px] text-[11px]', sm: 'h-6 min-w-[37px] rounded-[8px] text-[13px]', md: 'h-8 min-w-[50px] rounded-[11px] text-[15px]' } as const;

/** Hold colours as the map draws them (holdColours.ts), so a gym's raw neon pink or pure red sits calm on the dark page. */
const look = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? holdLook(hex) : null);
/** A hold colour as the map paints it (the raw value when it isn't a 6-digit hex). */
export const markPaint = (hex: string): string => look(hex)?.background ?? hex;
/** The grade's ink on a mark in that hold colour. */
export const markInk = (hex: string): string => look(hex)?.color ?? '#16141C';

/**
 * A climb's mark: a tile in the hold colour with the grade inside, the same as on the climber map. A two-colour hold
 * gets a corner of its second colour; a route's grade drops its "5." to fit. Screen readers get the colour's name with the grade.
 */
export function GradeDot({ color, grade, kind = 'boulder', size = 'sm' }: { color: Paint | undefined; grade: number | null; kind?: WallKind; size?: 'xs' | 'sm' | 'md' }) {
  const label = gradeLabelOf(grade, kind);
  const short = kind === 'rope' ? label.replace(/^5\./, '') : label;
  const a = color ? look(color.hex) : null;
  const b = color?.hex2 ? look(color.hex2) : null;
  const background = a ? (b ? `linear-gradient(135deg, ${a.background} 0 62%, ${b.background} 62%)` : a.background) : undefined;
  return (
    <span
      data-grade-mark
      className={`inline-flex shrink-0 items-center justify-center px-1.5 font-semibold tabular-nums leading-none tracking-tight ${a ? '' : 'border border-dashed border-fg-muted text-fg'} ${MARK_SIZE[size]}`}
      style={a ? { background, color: a.color, boxShadow: `inset 0 0 0 1px ${a.edge}` } : undefined}
    >
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{`${color?.name ?? 'No colour'} ${label}`}</span>
    </span>
  );
}

/** Plastic's climb-list mark: a thick bar of the hold colour down a row's left edge, split top and bottom for a two-colour hold. */
export function ColorBar({ color }: { color: Paint | undefined }) {
  const fill = color ? holdFill(color.hex, color.hex2, 180) : null;
  return (
    <span
      aria-hidden="true"
      className={`h-10 w-1.5 shrink-0 rounded-full ${fill ? '' : 'border border-dashed border-fg-muted'}`}
      style={{ background: fill ?? 'transparent', boxShadow: fill ? `inset 0 0 0 1px ${holdLook(color!.hex).edge}` : undefined }}
    />
  );
}
