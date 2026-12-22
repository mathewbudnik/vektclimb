// The wall sheet's shared pieces: where it sits, the wide-screen check, and the words after a log. The sheet itself is in
// WallSheetView.tsx, loaded only by the old shell (`?mapfirst=0`), so the map and the pages that read these stay light.
import { useEffect, useState } from 'react';
import type { ChipState } from '../design/sendState';
import { LOCATION_FIX } from '../log/tickView';
import type { LogOutcome } from '../log/useLogQueue';
import type { Box } from './model';

export const PANEL_W = 440;
export const SHEET_FRAC = 0.62;
const WIDE = '(min-width: 1024px)';
const isWide = () => typeof window !== 'undefined' && window.matchMedia(WIDE).matches;

/** Where the sheet sits over a map of `size`: right panel on desktop, bottom sheet on phones. */
export function sheetRect([w, h]: [number, number]): Box {
  return isWide() ? [w - PANEL_W, 0, w, h] : [0, h * (1 - SHEET_FRAC), w, h];
}

/** The part of the map the sheet leaves visible (minus the controls strip). */
/** The part of the map a wall's sheet leaves free; `top` is where the map's controls end. */
export function freeRect([w, h]: [number, number], top = 64): Box {
  return isWide() ? [0, top, w - PANEL_W, h - 40] : [0, top, w, h * (1 - SHEET_FRAC)];
}

export function useWide() {
  const [wide, setWide] = useState(isWide);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

/** Any chip lit on the sheet. */
export const hasLitMarks = (marks: Record<string, ChipState>): boolean => Object.values(marks).some((m) => m !== 'idle');

/** The last log from this sheet: the XP the server paid (none before it answers), and how it stands. */
export type LogResult = { sends: number; xp: number; state: 'syncing' | 'queued' | 'saved' | 'failed'; outcome?: LogOutcome };

const STATE_TEXT: Record<LogResult['state'], string> = {
  syncing: 'syncing',
  queued: 'queued',
  saved: 'saved',
  failed: 'not saved',
};

/** The line beside LOG after a log. With the game off a synced log reads "Logged N": nothing was scored, so no XP or territory words. */
export function LogResultLine({ result, gameOn }: { result: LogResult; gameOn: boolean }) {
  if (!gameOn && result.state === 'saved' && result.outcome?.status === 'synced') {
    return (
      <p data-log-result role="status" className="text-[13px] text-fg-muted tabular-nums">
        Logged {result.outcome.accepted.length}
      </p>
    );
  }
  return (
    <p data-log-result aria-live="polite" className="flex items-baseline gap-2 text-[13px] text-fg-muted tabular-nums">
      {/* The one score name is XP; a repeat earns none, and "+0" read as nothing counted. */}
      {result.xp > 0 && <span className="text-[22px] leading-none font-medium text-fg">+{result.xp} XP</span>}
      <span>
        {result.sends} sent, {STATE_TEXT[result.state]}
      </span>
    </p>
  );
}

/** Why some of this log earned no territory, in plain words. */
/** `short`: the dock's one-line form, for a send that saved but took no territory now. */
export function notices(r: LogResult): { code: string; text: string; short?: string }[] {
  if (r.state === 'failed') {
    return [
      {
        code: 'no-storage',
        text: 'Not saved. This browser can’t keep sends offline and the server didn’t answer. Tap them again and retry.',
      },
    ];
  }
  if (r.outcome?.status !== 'synced') return [];
  const { accepted, rejected } = r.outcome;
  const out: { code: string; text: string; short?: string }[] = [];
  if (accepted.some((a) => a.reason === 'unverified')) {
    out.push({ code: 'unverified', text: `Unverified location. Saved, but no territory: your phone didn’t confirm you’re at the gym. ${LOCATION_FIX}`, short: 'No territory · location not confirmed' });
  }
  if (accepted.some((a) => a.reason === 'stale')) {
    out.push({ code: 'stale', text: 'Earlier day. Saved, but no territory: a wall changes only for a same-day check-in.', short: 'No territory · earlier day' });
  }
  if (accepted.some((a) => a.reason === 'outside_hours')) {
    out.push({ code: 'outside-hours', text: 'Outside hours. Saved, but no territory: it only counts while the gym is open.', short: 'No territory · gym closed' });
  }
  if (accepted.some((a) => a.reason === 'held')) {
    out.push({ code: 'held', text: 'Held for a day. Saved. A send this far above your tier waits 24 hours before it takes territory.', short: 'Territory in 24 h' });
  }
  if (rejected.some((x) => x.reason === 'bad_day')) {
    out.push({ code: 'bad-day', text: "That day isn't open for this climb" });
  }
  if (rejected.some((x) => x.reason === 'set_ended_before_tap')) {
    out.push({ code: 'new-set', text: 'New set. This wall was reset before these sends were tapped, so they weren’t saved.' });
  }
  return out;
}
