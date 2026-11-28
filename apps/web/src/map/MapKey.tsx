// The map's key: a small card over the map that says what the area markers mean. Opens from the Key
// button beside Fit; a second tap, Escape, or a tap anywhere else closes it.
import { useEffect, useRef, useState } from 'react';
import { VektGlyphContent, type IconName, type VektGlyphName, type VektSurface } from '../design/icons';

const KEY_GLYPH: Partial<Record<IconName, VektGlyphName>> = {
  sword: 'contested',
  contested: 'contested',
  hourglass: 'fading',
  fading: 'fading',
};

const BADGE_SURFACE: Record<'c' | 'v' | 'open', VektSurface | undefined> = {
  c: 'indigo',
  v: 'coral',
  open: undefined,
};

function Badge({ ink, icon }: { ink: 'c' | 'v' | 'open'; icon?: IconName }) {
  const glyph = icon ? KEY_GLYPH[icon] : undefined;
  return (
    <svg viewBox="-16 -16 32 32" className="size-8 shrink-0" aria-hidden="true">
      {ink === 'open' ? (
        <circle r={12} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.5} strokeDasharray="3 3" />
      ) : (
        <circle r={13} fill={ink === 'c' ? 'var(--ink-cobalt)' : 'var(--ink-vermilion)'} />
      )}
      {glyph && (
        <svg x={-9} y={-9} width={18} height={18} viewBox="0 0 48 48" className="vk-svg" data-surface={BADGE_SURFACE[ink]}>
          <VektGlyphContent name={glyph} />
        </svg>
      )}
    </svg>
  );
}

const ROWS: { badge: Parameters<typeof Badge>[0]; title: string; text: string }[] = [
  { badge: { ink: 'c' }, title: 'Indigo', text: 'You or your crew hold it' },
  { badge: { ink: 'v' }, title: 'Red', text: 'A rival holds it' },
  { badge: { ink: 'open' }, title: 'Dashed', text: 'Nobody holds it yet' },
  { badge: { ink: 'open', icon: 'sword' }, title: 'Contested battle', text: 'Rivals are actively fighting to take it' },
  { badge: { ink: 'open', icon: 'hourglass' }, title: 'Fading timer', text: 'Hold strength is draining — open to attack' },
];

export function MapKey() {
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
          className="absolute right-0 bottom-12 z-20 flex w-[264px] flex-col gap-2.5 rounded-xl border border-hair-strong bg-bg p-3.5 shadow-[0_8px_24px_rgb(0_0_0/0.12)]"
        >
          {ROWS.map((r) => (
            <div key={r.title} className="flex items-center gap-3">
              <Badge {...r.badge} />
              <div className="flex min-w-0 flex-col">
                <span className="text-[14px] font-semibold leading-tight">{r.title}</span>
                <span className="text-[13px] leading-snug text-fg-muted">{r.text}</span>
              </div>
            </div>
          ))}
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
