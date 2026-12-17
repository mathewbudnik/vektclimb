// The one wall-level action tile on the board: 52 px tall, 16 px corners, words at weight 500, along the bottom. Start the
// day is white; publishing a wall is filled in the wall's colour.
import type { ReactNode } from 'react';

type Props = { fill: string; ink: string; busy?: boolean; shaking?: boolean; onPress: () => void; attr: string; children: ReactNode };

export function Tile({ fill, ink, busy, shaking, onPress, attr, children }: Props) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-[max(16px,env(safe-area-inset-bottom))]">
      <button
        type="button"
        {...{ [attr]: true }}
        disabled={busy}
        onClick={onPress}
        style={{ background: fill, color: ink }}
        className={`vekt-press pointer-events-auto flex h-[52px] w-full max-w-[400px] items-center justify-center gap-2 rounded-[16px] px-5 text-[16px] font-medium disabled:opacity-60 ${shaking ? 'vekt-shake' : ''}`}
      >
        {children}
      </button>
    </div>
  );
}
