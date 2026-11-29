// The map's key: a small card over the map that says what each signal on this view means. Opens from the Key
// button beside Fit; a second tap, Escape, or a tap anywhere else closes it.
import { useEffect, useRef, useState } from 'react';
import { iconPaths } from '../design/icons';
import { CITRON } from './IsoWall';
import type { MapView } from './print';

const COBALT = 'var(--ink-cobalt)';
// Red is never a crew colour: the key's second ink is a palette ink (Teal).
const RIVAL = '#00838A';

type Swatch = 'ink' | 'dots' | 'swords' | 'badge' | 'pin' | 'citron' | 'trophy' | 'flash';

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
      {kind === 'pin' && (
        <>
          <circle r={7} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.5} />
          <circle r={3} fill="var(--fg)" />
        </>
      )}
      {kind === 'citron' && <circle r={11} fill={CITRON} />}
      {(kind === 'trophy' || kind === 'flash') && (
        <g transform="translate(-10 -10) scale(0.078)" fill="var(--indigo)">
          <path d={iconPaths(kind).fill} opacity={0.25} />
          <path d={iconPaths(kind).line} />
        </g>
      )}
    </svg>
  );
}

/** The key lists exactly the signals the view draws, in plain words (spec "Signals per view"). */
export const KEY_LINES: Record<MapView, { swatch: Swatch; title: string; text: string }[]> = {
  individual: [
    { swatch: 'ink', title: 'Wall ink', text: 'who holds the wall' },
    { swatch: 'dots', title: 'Darker dots', text: 'held more strongly; it thins as the holder fades' },
    { swatch: 'swords', title: 'Two inks and swords', text: 'someone is within one send of taking it' },
    { swatch: 'pin', title: 'Pins', text: 'the climbs, in their hold colour' },
    { swatch: 'citron', title: 'Yellow', text: "what you've selected" },
    { swatch: 'trophy', title: 'Trophy bounty', text: 'hold the wall at Monday\'s close for extra XP' },
    { swatch: 'flash', title: 'Lightning bounty', text: 'send the marked climb for extra XP' },
  ],
  crew: [
    { swatch: 'ink', title: 'Floor ink', text: 'the crew holding that section' },
    { swatch: 'badge', title: 'Badge', text: 'who holds the section, or Open' },
    { swatch: 'swords', title: 'Two inks and swords', text: 'another crew is within one send of taking it' },
    { swatch: 'pin', title: 'Pins', text: 'the climbs, in their hold colour' },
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

export function MapKey({ view }: { view: MapView }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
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
          className="absolute right-0 bottom-12 z-20 flex w-[288px] flex-col rounded-xl border border-hair-strong bg-bg p-3.5 shadow-[0_8px_24px_rgb(0_0_0/0.12)]"
        >
          <MapKeyRows view={view} />
        </div>
      )}
      <button
        type="button"
        data-open-key
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="vekt-press h-11 px-3 text-[13px] font-medium text-fg hover:underline"
      >
        Key
      </button>
    </div>
  );
}
