// Profile: the session list, one row per gym-day that opens its session page (sessions-feed spec, call 9), each with its private switch.
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { gymInfo, sessionId, type ImportedDay, type LogReason, type PlayerSession, type SessionPrivacyList } from '@vekt/shared';
import { useState } from 'react';
import { setSessionPrivate } from '../feed/api';
import { privateNote } from '../feed/cards/SessionCard';
import { useGameOn } from '../gym/useGameOn';
import { SESSION_PRIVACY_KEY, useSessionPrivacy } from '../feed/useFeed';
import { Switch } from '../push/NotificationSettings';
import { importClimbLine, importDayLine } from '../safety/importCopy';
import { sentOnTryLine, sessionLine } from './sessionCopy';
import { useMe } from '../session';
import { useSessions } from './useSessions';

const note = 'text-[15px] leading-[1.4] text-fg-muted';

export const NOT_SCORED: Record<LogReason, string> = {
  game_off: 'territory game is off here',
  outside_hours: 'outside hours',
  unverified: 'location not confirmed',
  stale: 'logged too late',
  old_set: 'set replaced',
  ungraded: 'no grade',
  held: 'held for a day',
};

/** "2026-11-26" is a gym-local calendar day, so format it in UTC to keep it that day. */
const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayLabel = (day: string) =>
  DAY.format(new Date(`${day}T00:00:00Z`)).replace(',', '');

/** One card per gym-day: the same day at two gyms is two sessions. */
export const sessionKey = (s: Pick<PlayerSession, 'gym' | 'day'>) => `${s.gym}-${s.day}`;

/** Keep one session out of the feed. `on: null` while the list of private sessions loads. Saves at once, puts itself back on failure. */
function PrivateSwitch({ s, userId, on }: { s: PlayerSession; userId: string; on: boolean | null }) {
  const qc = useQueryClient();
  const gameOn = useGameOn();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = sessionId(userId, s.gym, s.day);

  async function toggle() {
    const next = !on;
    const before = qc.getQueryData<SessionPrivacyList>(SESSION_PRIVACY_KEY);
    qc.setQueryData<SessionPrivacyList>(SESSION_PRIVACY_KEY, (l) => l && { private: next ? [...l.private, id] : l.private.filter((p) => p !== id) }); // optimistic
    setBusy(true);
    setError('');
    try {
      await setSessionPrivate(s.gym, s.day, next);
    } catch {
      qc.setQueryData(SESSION_PRIVACY_KEY, before);
      setError('Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
    void qc.invalidateQueries({ queryKey: ['feed'] });
  }

  return (
    <div data-session-private className="pb-2">
      <Switch label="Keep this session private" on={on} disabled={busy} onToggle={() => void toggle()} />
      <p className={note}>{privateNote(gameOn)}</p>
      {error ? (
        <p role="alert" className="text-[15px] font-medium">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SessionCard({ s, userId, isPrivate }: { s: PlayerSession; userId: string | null; isPrivate: boolean | null }) {
  // A send at a game-off gym is not a miss: nothing was scoring there.
  const unscored = s.sends - s.scored - s.climbs.filter((c) => !c.scored && c.reason === 'game_off').length;
  const tryLine = sentOnTryLine(s.climbs);
  const row = 'vekt-press flex min-h-11 w-full flex-col items-start gap-0.5 py-2 text-left text-fg';
  const summary = (
    <>
      <span className="flex w-full items-baseline gap-3">
        <span className="text-[15px] font-semibold">{dayLabel(s.day)}</span>
        <span className="text-[15px] text-fg-muted">{gymInfo(s.gym).name}</span>
        {s.xp > 0 ? <span className="ml-auto text-[15px] tabular-nums text-yours">+{s.xp} XP</span> : null}
      </span>
      <span className="text-[13px] text-fg-muted tabular-nums">{sessionLine(s)}</span>
      {tryLine ? <span data-session-tries className="text-[13px] text-fg-muted tabular-nums">{tryLine}</span> : null}
      {unscored > 0 ? <span className={note}>{unscored} not scored</span> : null}
    </>
  );
  return (
    <li data-session={s.day} data-session-gym={s.gym} className="border-t border-hair">
      {userId ? (
        <Link to="/session/$id" params={{ id: sessionId(userId, s.gym, s.day) }} data-session-link className={row}>
          {summary}
        </Link>
      ) : (
        <div className={row}>{summary}</div>
      )}
      {userId ? <PrivateSwitch s={s} userId={userId} on={isPrivate} /> : null}
    </li>
  );
}

/** Rendered only once there are sessions, so a climber with none makes no privacy request. */
function SessionList({ sessions }: { sessions: PlayerSession[] }) {
  const userId = useMe().data?.id ?? null;
  const privacy = useSessionPrivacy();
  const ids = privacy.data ? new Set(privacy.data.private) : null;
  return (
    <>
      {privacy.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-x-2">
          <p className={note}>Couldn't load which sessions are private.</p>
          <button type="button" onClick={() => void privacy.refetch()} className="vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4">
            Retry
          </button>
        </div>
      ) : null}
      <ul data-sessions>
        {sessions.map((s) => (
          <SessionCard key={sessionKey(s)} s={s} userId={userId} isPrivate={ids && userId ? ids.has(sessionId(userId, s.gym, s.day)) : null} />
        ))}
      </ul>
    </>
  );
}

/** K24: days of climbs imported from a CSV. No links, no privacy switch, no XP: nothing here was logged in VEKT. */
export function ImportedDays({ days, moreDays }: { days: ImportedDay[]; moreDays: number }) {
  if (days.length === 0) return null;
  return (
    <div data-imported-days className="flex flex-col pt-3">
      <h3 className="text-[15px] font-semibold">Logged before VEKT</h3>
      <ul>
        {days.map((d) => (
          <li key={d.day} data-imported-day={d.day} className="border-t border-hair first:border-t-0">
            <details>
              <summary className="vekt-press flex min-h-11 cursor-pointer list-none flex-col items-start justify-center gap-0.5 py-2 [&::-webkit-details-marker]:hidden">
                <span className="text-[15px] font-semibold">{dayLabel(d.day)}</span>
                <span className="text-[13px] text-fg-muted tabular-nums">{importDayLine(d)}</span>
              </summary>
              <ul className="flex flex-col gap-1 pb-2">
                {d.climbs.map((c) => (
                  <li key={c.id} className="break-words text-[15px] leading-[1.4]">
                    {importClimbLine(c)}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
      {moreDays > 0 ? <p className={note}>And {moreDays.toLocaleString('en-US')} earlier {moreDays === 1 ? 'day' : 'days'}.</p> : null}
    </div>
  );
}

export function SessionsSection({ enabled }: { enabled: boolean }) {
  const q = useSessions(enabled);
  if (q.isError) {
    return (
      <div role="alert" data-sessions-error className="flex flex-col items-start gap-2">
        <p className="text-[15px] leading-[1.4]">Couldn't load your sessions.</p>
        <button type="button" onClick={() => void q.refetch()} className="vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4">
          Retry
        </button>
      </div>
    );
  }
  if (!q.data) return <p className={note} aria-busy="true">Reading your sessions.</p>;
  const imported = <ImportedDays days={q.data.imported ?? []} moreDays={q.data.importedMoreDays ?? 0} />;
  if (q.data.sessions.length === 0) {
    return (
      <>
        <p className="text-[15px] leading-[1.4]">No sessions yet. Log a climb and it shows up here.</p>
        {imported}
      </>
    );
  }
  return (
    <>
      <SessionList sessions={q.data.sessions} />
      {imported}
    </>
  );
}
