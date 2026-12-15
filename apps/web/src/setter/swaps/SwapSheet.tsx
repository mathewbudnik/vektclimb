// Swap your climb's grade or colour with another climb of the day: pick Grade or Colour, tap a climb, the footer shows both as they will be.
import { useState } from 'react';
import type { SetterClimb } from '@vekt/shared';
import { RemixIcon } from '../../design/remixIcons';
import { Btn, Rows, Segmented, rowLight } from '../fields';
import { SetterError, useRefreshSetter, useSetterDay } from '../api';
import { swapClimbs } from '../apiSwaps';
import { kindOf, useSetterRopes } from '../apiRopes';
import { Sheet } from '../Sheet';
import { GradeDot } from '../Swatch';
import { swapError, swapPartners, type SwapWhat } from './swaps';

type Props = { slug: string; date: string; climb: SetterClimb; onClose: () => void; onDone: () => void };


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
      <Btn kind="fill" disabled={busy} onClick={() => void swap()}>
        Swap
      </Btn>
    </div>
  );

  return (
    <Sheet label="Swap" onClose={onClose} footer={footer}>
      <h2 className="flex items-center gap-2 type-title">
        {dot(mine, mine.colorId, mine.grade)}
        Swap
      </h2>
      <Segmented
        label="Swap what"
        value={what}
        options={[
          { value: 'grade', label: 'Grade' },
          { value: 'colour', label: 'Colour' },
        ]}
        onChange={choose}
      />
      {error && <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{error}</p>}
      {partners.length === 0 && <p className="text-[15px] text-fg-muted">Nothing to swap with.</p>}
      <Rows>
        {partners.map((c) => (
          <div key={c.id}>
            <button
              type="button"
              aria-pressed={c.id === pickedId}
              {...rowLight}
              className="vekt-glass-row flex min-h-[50px] w-full cursor-pointer items-center gap-3 px-4 py-2 text-left aria-pressed:font-semibold"
              onClick={() => {
                setPickedId(c.id);
                setError(null);
              }}
            >
              {dot(c, c.colorId, c.grade)}
              <span className="min-w-0 flex-1 truncate text-[15px]">{walls.get(c.wallId)}</span>
              <span className="shrink-0 text-[13px] text-fg-muted">{who(c)}</span>
              {c.id === pickedId && <RemixIcon name="check" className="size-5 shrink-0 text-[color:var(--setter-accent)]" />}
            </button>
          </div>
        ))}
      </Rows>
    </Sheet>
  );
}
