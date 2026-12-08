// Swap your climb's grade or colour with another climb of the day: pick Grade or Colour, tap a climb, the footer shows both as they will be.
import { useState } from 'react';
import type { SetterClimb } from '@vekt/shared';
import { pill } from '../../design/pill';
import { SetterError, useRefreshSetter, useSetterDay } from '../api';
import { swapClimbs } from '../apiSwaps';
import { kindOf, useSetterRopes } from '../apiRopes';
import { Sheet } from '../Sheet';
import { primary } from '../SetterShell';
import { GradeDot } from '../Swatch';
import { swapError, swapPartners, type SwapWhat } from './swaps';

type Props = { slug: string; date: string; climb: SetterClimb; onClose: () => void; onDone: () => void };

const toggle = `${pill} flex-1 aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg`;

export function SwapSheet({ slug, date, climb, onClose, onDone }: Props) {
  const { data: day } = useSetterDay(slug, date);
  const { data: ropes, isPending: ropesPending } = useSetterRopes(slug);
  const refresh = useRefreshSetter();
  const [what, setWhat] = useState<SwapWhat>('grade');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Wait for the wall kinds: until then every wall reads as boulder. A failed read falls back to boulder.
  if (!day || ropesPending) return null;

  const kind = (wallId: string) => kindOf(ropes, wallId);
  // The day's own copy carries the version the swap is sent with; it moves on with every poll.
  const mine = day.walls.flatMap((w) => w.set?.climbs ?? []).find((c) => c.id === climb.id) ?? climb;
  const partners = swapPartners(day, mine, what, kind);
  const picked = partners.find((c) => c.id === pickedId) ?? null;
  const colors = new Map(day.colors.map((c) => [c.id, c]));
  const walls = new Map(day.walls.map((w) => [w.id, w.name]));
  const who = (c: SetterClimb) => (c.claimedBy == null ? 'Pool' : c.claimedBy === day.me ? 'You' : (day.names[c.claimedBy] ?? 'Someone'));
  const dot = (c: SetterClimb, colorId: string | null, grade: number | null) => <GradeDot color={colors.get(colorId ?? '')} grade={grade} kind={kind(c.wallId)} size="md" />;
  const after = (c: SetterClimb, other: SetterClimb) => (what === 'grade' ? dot(c, c.colorId, other.grade) : dot(c, other.colorId, c.grade));

  const choose = (w: SwapWhat) => {
    setWhat(w);
    setPickedId(null);
    setError(null);
  };
  const swap = async () => {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      await swapClimbs({ a: { id: mine.id, version: mine.version }, b: { id: picked.id, version: picked.version }, what });
      await refresh();
      onDone();
    } catch (e) {
      setError(swapError(e, 'swap'));
      if (e instanceof SetterError && (e.status === 409 || e.status === 404)) await refresh();
    } finally {
      setBusy(false);
    }
  };

  const footer = picked && (
    <div className="flex items-center gap-3">
      <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-fg-muted">
        {after(mine, picked)}
        <span className="truncate">{who(mine)}</span>
        {after(picked, mine)}
        <span className="truncate">{who(picked)}</span>
      </span>
      <button type="button" className={primary} disabled={busy} onClick={() => void swap()}>
        Swap
      </button>
    </div>
  );

  return (
    <Sheet label="Swap" onClose={onClose} footer={footer}>
      <h2 className="flex items-center gap-2 text-[17px] font-semibold">
        {dot(mine, mine.colorId, mine.grade)}
        Swap
      </h2>
      <div className="flex gap-2">
        <button type="button" className={toggle} aria-pressed={what === 'grade'} onClick={() => choose('grade')}>
          Grade
        </button>
        <button type="button" className={toggle} aria-pressed={what === 'colour'} onClick={() => choose('colour')}>
          Colour
        </button>
      </div>
      {error && <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{error}</p>}
      {partners.length === 0 && <p className="text-[15px] text-fg-muted">Nothing to swap with.</p>}
      <ul className="flex flex-col">
        {partners.map((c) => (
          <li key={c.id} className="border-b border-hair last:border-0">
            <button
              type="button"
              aria-pressed={c.id === pickedId}
              className="vekt-press flex min-h-12 w-full items-center gap-3 py-2 text-left aria-pressed:font-semibold"
              onClick={() => {
                setPickedId(c.id);
                setError(null);
              }}
            >
              {dot(c, c.colorId, c.grade)}
              <span className="min-w-0 flex-1 truncate text-[15px]">{walls.get(c.wallId)}</span>
              <span className="shrink-0 text-[13px] text-fg-muted">{who(c)}</span>
              {c.id === pickedId && <span className="shrink-0 text-[15px]" aria-hidden="true">✓</span>}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
