// The belt (owner 2026-12-20): the middle card of the belt, opened: what there is to know about the climb, on the same glass.
import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchClimbPage } from '../../climb/useClimbPage';
import { colourName } from '../../climbsheet/climbFacts';
import { holdLook } from '../../map/holdLook';

type Props = { id: string; grade: string; hex: string; zone: string; setAt: number | null; /** Left out where climbs can't be changed. */ onChange?: () => void; /** Marks this climb as the first of a strip. Left out with Change, and for a boulder not up yet. */ onStrip?: () => void; onClose: () => void };
export function BeltInfo({ id, grade, hex, zone, setAt, onChange, onStrip, onClose }: Props) {
  // The press that opened it ends in a click: that one doesn't close it.
  const since = useRef(performance.now());
  const page = useQuery({ queryKey: ['belt-info', id], queryFn: () => fetchClimbPage(id), retry: false }).data;
  const at = page?.setDate ?? setAt;
  const days = at ? Math.max(0, Math.floor((Date.now() - at) / 864e5)) : null;
  const facts: [string, string][] = [
    ['Set', at ? new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '–'],
    ['Up for', days === null ? '–' : `${days} ${days === 1 ? 'day' : 'days'}`],
    ['Sends', page ? String(page.sends) : '–'],
    ['Climbers say', page?.crowdGrade != null ? `V${page.crowdGrade}` : '–'],
  ];
  return (
    <div data-belt-info className="belt-card relative overflow-hidden px-5 pt-4 pb-6" style={{ width: 'min(360px, calc(100vw - 28px))', borderRadius: 26, ['--near' as string]: 1 }}>
      <button type="button" aria-label="Back to the cards" onClick={() => performance.now() - since.current > 350 && onClose()} className="absolute inset-0" />
      <div className="pointer-events-none relative flex items-end justify-between">
        <div>
          <div className="text-[14px] font-medium text-white/75">{zone}</div>
          <div className="mt-1 text-[54px] leading-none font-semibold tracking-[-2px] tabular-nums">{grade}</div>
        </div>
        <div className="flex shrink-0 gap-2">
          {onStrip && <button type="button" data-belt-strip onClick={() => performance.now() - since.current > 350 && onStrip()} className="vekt-press pointer-events-auto h-11 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap" style={{ background: 'var(--day-solid)', color: 'var(--day-ink)' }}>Strip from here</button>}
          {onChange && <button type="button" onClick={() => performance.now() - since.current > 350 && onChange()} className="vekt-press pointer-events-auto h-11 rounded-full px-5 text-[15px] font-semibold" style={{ background: 'var(--day-pink)', color: 'var(--on-day-pink)' }}>Change</button>}
        </div>
      </div>
      <div className="pointer-events-none relative mt-4 grid grid-cols-4 gap-2">
        {facts.map(([k, v]) => (
          <div key={k}>
            <div className="text-[17px] font-semibold tabular-nums">{v}</div>
            <div className="text-[12px] text-white/70">{k}</div>
          </div>
        ))}
      </div>
      <div className="pointer-events-none relative mt-3 truncate text-[13px] text-white/75">{[`${colourName(hex)} holds`, page?.setters.length ? `set by ${page.setters.join(', ')}` : null].filter(Boolean).join(', ')}</div>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-[9px]" style={{ background: holdLook(hex).background, boxShadow: `inset 0 1px 0 ${holdLook(hex).edge}` }} />
    </div>
  );
}
