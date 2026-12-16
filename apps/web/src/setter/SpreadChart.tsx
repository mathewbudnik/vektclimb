// The climbs-per-grade chart: one bar per grade V0 to V10 (more when a higher grade is planned), then no grade, with the
// count on top of each bar and its grade underneath. `expected` draws a tick where a target says the bar should reach, or
// with `curve` one line through those points (the gym curve). `segments` splits each bar into the colours set at that
// grade, bottom up in the gym's colour order with a 2 px gap between them; a tap (or the mouse) on a column then shows
// its numbers.

import { useEffect, useRef, useState } from 'react';
import { gaps, gradeLabelOf, type GradeTargets, type WallKind } from '@vekt/shared';
import { labelLift } from './targets';

/** One colour's part of a grade's bar. */
export type Segment = { key: string; name: string; hex: string; hex2: string | null; count: number };

type Props = {
  planned: Record<string, number>;
  expected?: Record<string, number> | null;
  /** A shorter chart, for a header. */
  compact?: boolean;
  /** Route grades (round 3): bars from the easiest to the hardest planned, labelled without the "5." ("10a"). */
  kind?: WallKind;
  /** Each grade's colours, in the order they stack from the bottom. */
  segments?: Record<string, Segment[]> | null;
  /** Draw `expected` as one line across the grades instead of a tick on each. */
  curve?: boolean;
};

/** A route grade short enough for a bar: "5.10a" is "10a", "5.Intro" is "In". */
const shortRope = (k: string) => (k === 'none' ? '?' : gradeLabelOf(Number(k), 'rope').replace(/^5\./, '').replace('Intro', 'In'));

/** A two-colour hold paints half and half. A faint inner edge keeps black on the dark page. */
const paint = (s: Segment) => ({ background: s.hex2 ? `linear-gradient(90deg, ${s.hex} 50%, ${s.hex2} 50%)` : s.hex, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.14)' });

export function SpreadChart({ planned, expected = null, compact = false, kind = 'boulder', segments = null, curve = false }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // A tap anywhere else closes the numbers.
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
  const aim = (k: string) => (expected?.[k] ? px(expected[k] ?? 0) : null);
  const live = !!segments;
  // The curve runs from the first targeted grade to the last, through 0 for a grade between them with no weight.
  const aimed = keys.flatMap((k, i) => (k !== 'none' && expected?.[k] ? [i] : []));
  const line = curve && aimed.length > 1 ? keys.slice(aimed[0], aimed[aimed.length - 1]! + 1).map((k, j) => `${aimed[0]! + j + 0.5},${room - px(expected?.[k] ?? 0)}`).join(' ') : null;
  const words = (k: string) => `${long(k)}: ${planned[k] ?? 0} up${expected?.[k] != null ? `, target ${expected[k]}` : ''}`;
  const at = picked === null ? -1 : keys.indexOf(picked);
  return (
    <div ref={box} className={`relative flex items-end gap-1 ${compact ? 'h-[88px]' : 'h-32'}`} {...(live ? { role: 'group', 'aria-label': 'Climbs per grade' } : { role: 'img', 'aria-label': `Climbs per grade: ${keys.filter((k) => planned[k]).map((k) => `${long(k)} ${planned[k]}`).join(', ') || 'none yet'}` })}>
      {keys.map((k) => {
        const bar = planned[k] ? Math.max(6, px(planned[k] ?? 0)) : 2;
        const tick = line ? null : aim(k);
        const segs = segments?.[k]?.filter((s) => s.count > 0) ?? [];
        const col = 'relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1';
        const body = (
          <>
            <span className="text-[12px] font-semibold tabular-nums" style={{ marginBottom: labelLift(bar, aim(k)) }}>{planned[k] ?? ''}</span>
            {segs.length > 0 && planned[k] ? (
              <div className="flex w-full flex-col-reverse gap-[2px] overflow-hidden rounded-t" style={{ height: `${Math.max(bar, segs.length * 3 - 2)}px` }} data-stack={k}>
                {segs.map((s) => (
                  <div key={s.key} className="min-h-px w-full" style={{ flex: `${s.count} 1 0px`, ...paint(s) }} />
                ))}
              </div>
            ) : (
              <div className={`w-full rounded-t ${planned[k] ? 'bg-fg' : 'bg-white/[0.1]'}`} style={{ height: `${bar}px` }} />
            )}
            {tick !== null && <div className="absolute inset-x-0 h-0.5 bg-ink-vermilion-text" style={{ bottom: `${tick + 18}px` }} aria-hidden="true" />}
            <span className="text-[11px] text-fg-muted">{kind === 'rope' ? shortRope(k) : k === 'none' ? 'V?' : `V${k}`}</span>
          </>
        );
        return live ? (
          <button
            key={k}
            type="button"
            className={`${col} cursor-pointer rounded-md outline-offset-2 aria-expanded:bg-white/[0.06]`}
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
      {line && (
        <svg aria-hidden="true" className="pointer-events-none absolute left-0 w-full text-fg" style={{ bottom: 18, height: room }} viewBox={`0 0 ${keys.length} ${room}`} preserveAspectRatio="none">
          <polyline points={line} fill="none" stroke="#121214" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <polyline points={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {at > -1 && picked !== null && (
        <div
          role="status"
          className="vekt-glass-menu pointer-events-none absolute bottom-full z-20 mb-2 flex w-44 flex-col gap-1 rounded-[14px] px-3 py-2 text-[13px]"
          style={at < keys.length / 2 ? { left: `${(at / keys.length) * 100}%` } : { right: `${((keys.length - 1 - at) / keys.length) * 100}%` }}
        >
          <p className="font-semibold">{words(picked)}</p>
          {(segments?.[picked] ?? []).filter((s) => s.count > 0).map((s) => (
            <p key={s.key} className="flex items-center gap-2">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={paint(s)} />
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
