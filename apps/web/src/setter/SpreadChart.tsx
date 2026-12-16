// The climbs-per-grade chart: one bar per grade V0 to V10 (more when a higher grade is planned), then no grade, with the
// count on top of each bar and its grade underneath. `expected` draws a tick where a target says the bar should reach;
// with `diff` each count also says how far it is off that ("13 +4"). With `segments` a tap (or the mouse) on a column
// shows its climbs by colour (the phone's Reports, owner 2026-12-16).

import { useEffect, useRef, useState } from 'react';
import { gaps, gradeLabelOf, type GradeTargets, type WallKind } from '@vekt/shared';
import { labelLift } from './targets';

type Props = {
  planned: Record<string, number>;
  expected?: Record<string, number> | null;
  /** A shorter chart, for a header. */
  compact?: boolean;
  /** Route grades (round 3): bars from the easiest to the hardest planned, labelled without the "5." ("10a"). */
  kind?: WallKind;
  /** Beside each count, how far it is off `expected` ("+4", "−3"); nothing when it's on. */
  diff?: boolean;
  /** Each grade's climbs by colour: a tap on a column shows them. */
  segments?: Record<string, Segment[]> | null;
};

/** One colour's climbs at a grade. */
export type Segment = { key: string; name: string; hex: string; hex2: string | null; count: number };

const offBy = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

/** A route grade short enough for a bar: "5.10a" is "10a", "5.Intro" is "In". */
const shortRope = (k: string) => (k === 'none' ? '?' : gradeLabelOf(Number(k), 'rope').replace(/^5\./, '').replace('Intro', 'In'));

export function SpreadChart({ planned, expected = null, compact = false, kind = 'boulder', diff = false, segments = null }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // A tap anywhere else closes a column's colours.
  useEffect(() => {
    if (picked === null) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setPicked(null);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [picked]);
  const graded = Object.keys(planned).filter((k) => k !== 'none').map(Number);
  const top = kind === 'rope' ? Math.max(0, ...graded) : Math.max(10, ...graded);
  const bottom = kind === 'rope' && graded.length ? Math.min(...graded) : 0;
  const keys = [...Array.from({ length: top - bottom + 1 }, (_, g) => String(g + bottom)), ...(planned.none ? ['none'] : [])];
  const long = (k: string) => (k === 'none' ? 'no grade' : gradeLabelOf(Number(k), kind));
  const max = Math.max(1, ...Object.values(planned), ...Object.values(expected ?? {}));
  const room = compact ? 44 : 72;
  const px = (n: number) => Math.round((n / max) * room);
  const off = (k: string) => (diff && expected?.[k] != null ? (planned[k] ?? 0) - expected[k]! : 0);
  const words = (k: string) => `${long(k)}: ${planned[k] ?? 0} up${expected?.[k] != null ? `, target ${expected[k]}` : ''}`;
  const live = !!segments;
  const at = picked === null ? -1 : keys.indexOf(picked);
  return (
    <div
      ref={box}
      className={`relative flex items-end gap-1 ${compact ? 'h-[88px]' : 'h-32'}`}
      {...(live ? { role: 'group', 'aria-label': 'Climbs per grade' } : { role: 'img', 'aria-label': `Climbs per grade: ${keys.filter((k) => planned[k]).map((k) => `${long(k)} ${planned[k]}`).join(', ') || 'none yet'}` })}
    >
      {keys.map((k) => {
        const bar = planned[k] ? Math.max(6, px(planned[k] ?? 0)) : 2;
        const tick = expected?.[k] ? px(expected[k] ?? 0) : null;
        const col = 'relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1';
        const body = (
          <>
            <span className="whitespace-nowrap text-[12px] font-semibold tabular-nums" style={{ marginBottom: labelLift(bar, tick) }}>
              {planned[k] ?? (off(k) !== 0 ? 0 : '')}
              {off(k) !== 0 && <span className="ml-px text-[10px] font-medium text-fg-muted">{offBy(off(k))}</span>}
            </span>
            <div className={`w-full rounded-t ${planned[k] ? 'bg-fg' : 'bg-white/[0.1]'}`} style={{ height: `${bar}px` }} />
            {tick !== null && <div className="absolute inset-x-0 h-0.5 bg-ink-vermilion-text" style={{ bottom: `${tick + 18}px` }} aria-hidden="true" />}
            <span className="text-[11px] text-fg-muted">{kind === 'rope' ? shortRope(k) : k === 'none' ? 'V?' : `V${k}`}</span>
          </>
        );
        return live ? (
          <button
            key={k}
            type="button"
            className={`${col} cursor-pointer rounded-md aria-expanded:bg-white/[0.06]`}
            aria-label={words(k)}
            aria-expanded={picked === k}
            onClick={() => setPicked(picked === k ? null : k)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(k)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
          >
            {body}
          </button>
        ) : (
          <div key={k} className={col}>
            {body}
          </div>
        );
      })}
      {at > -1 && picked !== null && (
        <div
          role="status"
          className="vekt-glass-menu pointer-events-none absolute bottom-full z-20 mb-2 flex w-44 flex-col gap-1 rounded-[14px] px-3 py-2 text-[13px]"
          style={at < keys.length / 2 ? { left: `${(at / keys.length) * 100}%` } : { right: `${((keys.length - 1 - at) / keys.length) * 100}%` }}
        >
          <p className="font-semibold">{words(picked)}</p>
          {(segments?.[picked] ?? []).map((s) => (
            <p key={s.key} className="flex items-center gap-2">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: s.hex2 ? `linear-gradient(90deg, ${s.hex} 50%, ${s.hex2} 50%)` : s.hex, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.2)' }} />
              <span className="min-w-0 flex-1 truncate">{s.name.toLowerCase()}</span>
              <span className="tabular-nums">{s.count}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Where a plan is two or more climbs off the targets, one line each ("2 short at V4"). Nothing when there are no targets or no gaps. */
export function GapLines({ targets, planned }: { targets: GradeTargets | null; planned: Record<string, number> }) {
  const found = gaps(targets, planned);
  if (found.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]" aria-label="Against the targets">
      {found.map((g) => (
        <li key={g.grade} className={g.diff < 0 ? 'font-semibold text-ink-vermilion-text' : 'text-fg-muted'}>{g.text}</li>
      ))}
    </ul>
  );
}
