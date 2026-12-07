// A colour's dot: split in two for a two-colour hold. Shared by the wall screen, the board, the count grid and the reports.
import type { SetterColor } from '@vekt/shared';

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
