// A colour's dot: split in two for a two-colour hold. Shared by the wall screen, the board and the count grid.
import type { SetterColor } from '@vekt/shared';

export function Swatch({ color }: { color: SetterColor | undefined }) {
  return (
    <span
      className="inline-block size-5 shrink-0 rounded-full border border-hair-strong"
      style={{ background: color ? (color.hex2 ? `linear-gradient(135deg, ${color.hex} 50%, ${color.hex2} 50%)` : color.hex) : 'transparent' }}
      aria-label={color?.name ?? 'No colour'}
      role="img"
    />
  );
}
