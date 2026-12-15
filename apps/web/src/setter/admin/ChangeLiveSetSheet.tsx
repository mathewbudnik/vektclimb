// Wall settings' Change live set (Plastic's Change Set, rebuild map §8 row 11), admins only: pick an older set of the
// wall, read what changes, and put it back up. The set that's up comes down and is banked, as at any reset.
import { useState } from 'react';
import type { AdminWall, LiveSetChoice } from '@vekt/shared';
import { SetterError, day } from '../api';
import { changeLiveSet, useLiveSetChoices } from '../apiAdmin';
import { nClimbs } from '../grades';
import { RemixIcon } from '../../design/remixIcons';
import { Btn, caption, rowLight, rows } from '../fields';
import { Sheet } from '../Sheet';

/** The button shows on a wall VEKT runs, that has been set before and isn't retired. */
export const canChangeLiveSet = (w: AdminWall, runByVekt: boolean): boolean => runByVekt && w.everSet && w.retiredAt == null;

/** What putting `next` up does, in words, for the confirm. */
export function changeWords(next: LiveSetChoice, up: LiveSetChoice | null, wallName: string): { title: string; lines: string[] } {
  return {
    title: `Put “${next.name}” back up`,
    lines: [
      `Goes live: ${next.name}, ${nClimbs(next.climbs)}.`,
      up ? `Comes down: ${up.name}, ${nClimbs(up.climbs)}. It’s banked like any reset.` : `Nothing is up on ${wallName} now, so nothing comes down.`,
      'Climbers keep every climb they logged on both sets. On the climber map the climbs going back up start with no sends.',
    ],
  };
}

const message = (e: unknown): string => {
  const code = e instanceof SetterError ? e.code : '';
  if (code === 'changed') return 'Someone changed what’s up on this wall just now. Look again.';
  if (code === 'nothing_to_put_up') return 'Every climb in that set was stripped, so there’s nothing to put back up.';
  if (code === 'set_not_found' || code === 'not_past') return 'That set isn’t one of this wall’s older sets any more. Look again.';
  if (code === 'not_run_by_vekt') return 'This gym is still run in Plastic. Take it over first.';
  if (code === 'admin_only') return 'Only admins can change the live set.';
  return 'That didn’t go through. Try again.';
};

const row = 'vekt-glass-row flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left disabled:cursor-default disabled:opacity-50';

function SetLine({ s }: { s: LiveSetChoice }) {
  return (
    <span className="min-w-0">
      <span className="block truncate text-[16px]">{s.name}</span>
      <span className="block text-[13px] text-fg-muted">
        Set {day(s.setDate)} · {s.climbs > 0 ? nClimbs(s.climbs) : 'Nothing left to put up'}
      </span>
    </span>
  );
}

export function ChangeLiveSetSheet({ wall, onDone, onClose }: { wall: AdminWall; onDone: () => Promise<unknown> | void; onClose: () => void }) {
  const choices = useLiveSetChoices(wall.id);
  const [picked, setPicked] = useState<LiveSetChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = `Change the live set on ${wall.shown}`;
  const cancel = (
    <Btn className="self-start" onClick={onClose}>
      Cancel
    </Btn>
  );

  if (!choices.data)
    return (
      <Sheet label={label} onClose={onClose}>
        <h2 className="type-title">{label}</h2>
        <p className="text-[15px] text-fg-muted">{choices.isError ? 'The sets didn’t load. Try again.' : 'Loading…'}</p>
        {cancel}
      </Sheet>
    );
  const { current, past } = choices.data;

  if (picked) {
    const words = changeWords(picked, current, wall.shown);
    const go = async () => {
      setBusy(true);
      setError(null);
      try {
        await changeLiveSet(wall.id, picked.id, current?.id ?? null);
        await onDone();
        onClose();
      } catch (e) {
        setError(message(e));
        setBusy(false);
        void choices.refetch();
      }
    };
    return (
      <Sheet label={words.title} onClose={onClose}>
        <h2 className="type-title">{words.title}?</h2>
        <ul className="flex flex-col gap-2 text-[15px]">
          {words.lines.map((l, i) => (
            <li key={l} className={i === 2 ? 'text-fg-muted' : 'text-fg'}>{l}</li>
          ))}
        </ul>
        {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
        <div className="flex gap-2">
          <Btn disabled={busy} onClick={() => (setPicked(null), setError(null))}>
            Back
          </Btn>
          <Btn kind="fill" className="flex-1" disabled={busy} onClick={() => void go()}>
            Put it back up
          </Btn>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet label={label} onClose={onClose}>
      <h2 className="type-title">{label}</h2>
      <section className="flex flex-col gap-2">
        <h3 className={`px-1 ${caption}`}>Up now</h3>
        {current ? (
          <div className="flex min-h-14 items-center rounded-[14px] bg-white/[0.06] px-4 py-2">
            <SetLine s={current} />
          </div>
        ) : (
          <p className="text-[15px] text-fg-muted">Nothing is up.</p>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h3 className={`px-1 ${caption}`}>Older sets</h3>
        {past.length === 0 ? (
          <p className="text-[15px] text-fg-muted">This wall has no older set to put back up.</p>
        ) : (
          <div className={rows}>
            {past.map((s) => (
              <button key={s.id} type="button" {...rowLight} className={row} disabled={s.climbs === 0} onClick={() => setPicked(s)}>
                <SetLine s={s} />
                <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-[#6F6E76]" />
              </button>
            ))}
          </div>
        )}
      </section>
      {cancel}
    </Sheet>
  );
}
