// A colour's dot: split in two for a two-colour hold. Shared by the wall screen, the board, the count grid and the reports.
import { gradeLabelOf, type SetterColor, type WallKind } from '@vekt/shared';
import { holdLook } from '../map/holdLook';

type Paint = Pick<SetterColor, 'name' | 'hex' | 'hex2'>;

export function Swatch({ color, small = false }: { color: Paint | undefined; small?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full border border-hair-strong ${small ? 'size-3.5' : 'size-5'}`}
      style={{ background: color ? (color.hex2 ? `linear-gradient(135deg, ${color.hex} 50%, ${color.hex2} 50%)` : color.hex) : 'transparent' }}
      aria-label={color?.name ?? 'No colour'}
      role="img"
    />
  );
}

const DARK_INK = '#121214';
const LIGHT_INK = '#ffffff';

/** A hex colour's relative luminance (WCAG), or null when it isn't a hex colour. */
const luminance = (hex: string): number | null => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const full = m[1]!.length === 3 ? [...m[1]!].map((ch) => ch + ch).join('') : m[1]!;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * The ink for a grade written on a hold colour: white where white reaches 4.5:1 contrast (grades are small text) (on both halves of a two-colour
 * hold), dark otherwise. Worked out from the colour's value, so a gym's own yellow or white reads right whatever it is named.
 */
export const inkOn = (hex: string, hex2?: string | null): typeof DARK_INK | typeof LIGHT_INK => {
  const carriesWhite = (h: string) => {
    const l = luminance(h);
    return l !== null && 1.05 / (l + 0.05) >= 4.5;
  };
  return [hex, ...(hex2 ? [hex2] : [])].every(carriesWhite) ? LIGHT_INK : DARK_INK;
};

// The climber map's mark (map/ClimbRows.tsx): a rounded tile 1.55 times as wide as it is tall, corners at a third of its
// height. Owner 2026-12-15: the setter side's circles did not match the map's colours.
const MARK_SIZE = { xs: 'h-5 min-w-[31px] rounded-[7px] text-[11px]', sm: 'h-6 min-w-[37px] rounded-[8px] text-[13px]', md: 'h-8 min-w-[50px] rounded-[11px] text-[15px]' } as const;

/** Hold colours as the map draws them (map/holdLook.ts), so a gym's raw neon pink or pure red sits calm on the dark page. */
const look = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? holdLook(hex) : null);
/** A hold colour as the map paints it (the raw value when it isn't a 6-digit hex). */
export const markPaint = (hex: string): string => look(hex)?.background ?? hex;
/** A hold's fill for a dot or a bar: the map's paint, split at `angle` for a two-color hold. */
export const holdFill = ({ hex, hex2 }: Pick<Paint, 'hex' | 'hex2'>, angle = 135): string =>
  hex2 ? `linear-gradient(${angle}deg, ${markPaint(hex)} 50%, ${markPaint(hex2)} 50%)` : markPaint(hex);
/** The bright edge that keeps a black hold from vanishing on the dark page; nothing for the other colors. */
export const blackEdge = (hex: string | null | undefined): string | undefined => {
  const l = hex ? look(hex) : null;
  return l?.family === 'black' ? `inset 0 0 0 1px ${l.edge}` : undefined;
};
/** The grade's ink on a mark in that hold colour. */
export const markInk = (hex: string, hex2?: string | null): string => look(hex)?.color ?? inkOn(hex, hex2);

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

const fill = (color: Paint | undefined, angle: number) =>
  color ? (color.hex2 ? `linear-gradient(${angle}deg, ${color.hex} 50%, ${color.hex2} 50%)` : color.hex) : 'transparent';

/** Plastic's climb-list mark: a thick bar of the hold colour down a row's left edge, split top and bottom for a two-colour hold. */
export function ColorBar({ color }: { color: Paint | undefined }) {
  return <span aria-hidden="true" className={`h-10 w-1.5 shrink-0 rounded-full ${color ? '' : 'border border-dashed border-fg-muted'}`} style={{ background: fill(color, 180) }} />;
}
