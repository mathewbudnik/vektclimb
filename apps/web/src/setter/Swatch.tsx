// A colour's dot: split in two for a two-colour hold. Shared by the wall screen, the board, the count grid and the reports.
import { gradeLabelOf, type SetterColor, type WallKind } from '@vekt/shared';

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

const DOT_SIZE = { xs: 'size-6 text-caption', sm: 'size-8 text-caption', md: 'size-10 text-body' } as const;
// A label past three characters ("Intro", "13a/b") drops a size so it stays inside the circle.
const DOT_SIZE_LONG = { xs: 'size-6 text-[7px]', sm: 'size-8 text-[9px]', md: 'size-10 text-caption' } as const;

const fill = (color: Paint | undefined, angle: number) =>
  color ? (color.hex2 ? `linear-gradient(${angle}deg, ${color.hex} 50%, ${color.hex2} 50%)` : color.hex) : 'transparent';

/**
 * Plastic's wall-map mark: a filled circle in the hold colour with the grade inside. A two-colour hold splits the circle; a
 * route's grade drops its "5." to fit. Screen readers get the colour's name with the grade.
 */
export function GradeDot({ color, grade, kind = 'boulder', size = 'sm' }: { color: Paint | undefined; grade: number | null; kind?: WallKind; size?: 'xs' | 'sm' | 'md' }) {
  const label = gradeLabelOf(grade, kind);
  const short = kind === 'rope' ? label.replace(/^5\./, '') : label;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-semibold tabular-nums leading-none tracking-tight ${color ? 'border-hair-strong' : 'border-dashed border-fg-muted text-fg'} ${(short.length > 3 ? DOT_SIZE_LONG : DOT_SIZE)[size]}`}
      style={color ? { background: fill(color, 135), color: inkOn(color.hex, color.hex2) } : undefined}
    >
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{`${color?.name ?? 'No colour'} ${label}`}</span>
    </span>
  );
}

/** Plastic's climb-list mark: a thick bar of the hold colour down a row's left edge, split top and bottom for a two-colour hold. */
export function ColorBar({ color }: { color: Paint | undefined }) {
  return <span aria-hidden="true" className={`h-10 w-1.5 shrink-0 rounded-full ${color ? '' : 'border border-dashed border-fg-muted'}`} style={{ background: fill(color, 180) }} />;
}
