// The map's key: a small card over the map that says what each signal on this view means. Opens from the Key
// button in the map's corner tools, to the left of them; a second tap, Escape, or a tap anywhere else closes it.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { iconPaths, VektGlyphContent } from '../design/icons';
import { ToolButton } from './ToolButton';
import { CITRON } from './IsoWall';
import type { MapView } from './print';

const COBALT = 'var(--ink-cobalt)';
// Red is never a crew colour: the key's second ink is a palette ink (Teal).
const RIVAL = '#00838A';

type Swatch = 'ink' | 'dots' | 'swords' | 'badge' | 'citron' | 'trophy' | 'flash';

/** One small picture per signal, 32 px square, drawn with the map's own inks. */
function SwatchArt({ kind }: { kind: Swatch }) {
  return (
    <svg viewBox="-16 -16 32 32" className="size-8 shrink-0" aria-hidden="true">
      {kind === 'ink' && (
        <>
          <rect x={-13} y={-9} width={14} height={18} rx={3} fill={COBALT} />
          <rect x={-1} y={-9} width={14} height={18} rx={3} fill={RIVAL} />
        </>
      )}
      {kind === 'dots' && (
        <>
          <rect x={-13} y={-10} width={26} height={20} rx={3} fill={COBALT} opacity={0.35} />
          {[-8, 0, 8].flatMap((x) => [-5, 5].map((y) => <circle key={`${x}:${y}`} cx={x} cy={y} r={x === -8 ? 3 : x === 0 ? 2 : 1} fill={COBALT} />))}
        </>
      )}
      {kind === 'swords' && (
        <>
          <path d="M0-13a13 13 0 0 0 0 26z" fill={COBALT} />
          <path d="M0-13a13 13 0 0 1 0 26z" fill={RIVAL} />
          {/* Plain white swords: the faceted contested glyph carries a red blade, and a crew is never red. */}
          <g transform="translate(-9 -9) scale(0.07)" fill="#fff">
            <path d={iconPaths('sword').line} />
          </g>
        </>
      )}
      {kind === 'badge' && (
        <>
          <circle r={13} fill={COBALT} />
          <text textAnchor="middle" y={4} fontSize={11} fontWeight={700} fill="#fff">
            LT
          </text>
        </>
      )}
      {kind === 'citron' && <circle r={11} fill={CITRON} />}
      {(kind === 'trophy' || kind === 'flash') && (
        <svg x={-11} y={-11} width={22} height={22} viewBox="0 0 48 48" className="vk-svg" overflow="visible">
          <VektGlyphContent name={kind} />
        </svg>
      )}
    </svg>
  );
}

/** The key lists exactly the signals the view draws, in plain words (spec "Signals per view"). */
export const KEY_LINES: Record<MapView, { swatch: Swatch; title: string; text: string }[]> = {
  individual: [
    { swatch: 'ink', title: 'Wall ink', text: 'who holds that piece of wall' },
    { swatch: 'dots', title: 'Darker dots', text: 'the holder has more of the points on that piece' },
    { swatch: 'swords', title: 'Two inks and swords', text: 'someone is within one send of taking it' },
    { swatch: 'citron', title: 'Yellow', text: "what you've selected" },
    { swatch: 'trophy', title: 'Trophy bounty', text: 'hold the wall at Wednesday\'s close for extra XP' },
    { swatch: 'flash', title: 'Lightning bounty', text: 'send the marked climb for extra XP' },
  ],
  crew: [
    { swatch: 'ink', title: 'Floor ink', text: 'the crew holding that wall' },
    { swatch: 'badge', title: 'Badge', text: 'who holds the wall, or Open' },
    { swatch: 'swords', title: 'Two inks and swords', text: 'another crew is close, and sent here in the last two days' },
    { swatch: 'citron', title: 'Yellow', text: "what you've selected" },
  ],
};

export function MapKeyRows({ view }: { view: MapView }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {KEY_LINES[view].map((r) => (
        <li key={r.title} data-key-row className="flex items-center gap-3">
          <SwatchArt kind={r.swatch} />
          <span className="min-w-0 text-[13px] leading-snug text-fg-muted">
            <span className="text-[14px] font-semibold text-fg">{r.title}</span> — {r.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The popover body: the optional `extra` slot on top, under a hairline, then the rows. */
export function MapKeyPanel({ view, extra }: { view: MapView; extra?: ReactNode }) {
  return (
    <>
      {extra != null && <div className="mb-3 border-b border-hair pb-3 empty:hidden">{extra}</div>}
      <MapKeyRows view={view} />
    </>
  );
}

export function MapKey({ view, extra }: { view: MapView; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  // The card grows up from the Key button: it may reach no higher than 12 px below the map's top.
  const [room, setRoom] = useState<number>();
  useLayoutEffect(() => {
    if (!open) return;
    const el = root.current;
    const map = el?.closest('[data-map-viewport]');
    if (el && map) setRoom(el.getBoundingClientRect().bottom - map.getBoundingClientRect().top - 12);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    // Capture: the map's tool wrappers stop pointerdown from bubbling, so a bubble listener never hears them.
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={root} className="pointer-events-auto relative" onPointerDown={(e) => e.stopPropagation()}>
      {open && (
        <div
          role="dialog"
          aria-label="Map key"
          data-map-key
          style={room === undefined ? undefined : { maxHeight: `min(${room}px, 480px)` }}
          className="absolute right-full bottom-0 z-20 mr-2 flex max-h-[480px] w-[min(288px,calc(100vw-5rem))] flex-col overflow-y-auto overscroll-contain rounded-xl border border-hair-strong bg-tile p-3.5 shadow-[0_8px_24px_rgb(0_0_0/0.12)]"
        >
          <MapKeyPanel view={view} extra={extra} />
        </div>
      )}
      <ToolButton icon="key" label="Key" data-open-key aria-expanded={open} onClick={() => setOpen((o) => !o)} />
    </div>
  );
}
