// Profile: the "This week" summary (three numbers over the 8-week sends line) and the session list,
// one card per gym-day that opens to its climbs, each with its private switch (Feed spec, call 6).
import { useQueryClient } from '@tanstack/react-query';
import { gymInfo, sessionId, type LogReason, type PlayerSession, type SessionClimb, type SessionPrivacyList, type Sessions } from '@vekt/shared';
import { useState } from 'react';
import { setSessionPrivate } from '../feed/api';
import { SESSION_PRIVACY_KEY, useSessionPrivacy } from '../feed/useFeed';
import { Switch } from '../push/NotificationSettings';
import { useMe } from '../session';
import { thisWeek } from './thisWeek';
import { useSessions } from './useSessions';

const note = 'text-[15px] leading-[1.4] text-fg-muted';

const NOT_SCORED: Record<LogReason, string> = {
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

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const climbLine = (c: SessionClimb) => [`${[c.grade, c.hold].filter(Boolean).join(' ')} on ${c.wall}`, c.flash ? 'Flashed' : null, c.reason ? `Not scored: ${NOT_SCORED[c.reason]}` : null].filter(Boolean).join('. ');

function WeeklyLine({ weeks }: { weeks: Sessions['weeks'] }) {
  const W = 320;
  const H = 72;
  const top = 8;
  const left = 8;
  const max = Math.max(1, ...weeks.map((w) => w.sends));
  const pts = weeks.map((w, i) => [left + (i * (W - 2 * left)) / Math.max(1, weeks.length - 1), top + (1 - w.sends / max) * (H - top - 22)] as const);
  const label = `Sends per week, last ${weeks.length} weeks: ${weeks.map((w) => w.sends).join(', ')}`;
  return (
    <svg data-weekly viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-[72px] w-full max-w-[420px] text-yours">
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y], i) => (
        <circle key={weeks[i]?.weekStart} cx={x} cy={y} r="3" fill="currentColor" />
      ))}
      <text x={left} y={H - 4} fontSize="12" fill="currentColor" className="tabular-nums" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {weeks.length - 1} weeks ago
      </text>
      <text x={W - left} y={H - 4} fontSize="12" fill="currentColor" textAnchor="end" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {weeks[weeks.length - 1]?.sends ?? 0} sends this week
      </text>
    </svg>
  );
}

/** Keep one session out of the feed. `on: null` while the list of private sessions loads. Saves at once, puts itself back on failure. */
function PrivateSwitch({ s, userId, on }: { s: PlayerSession; userId: string; on: boolean | null }) {
  const qc = useQueryClient();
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
      <p className={note}>Hidden from the feed. Walls you take still show your name.</p>
      {error ? (
        <p role="alert" className="text-[15px] font-medium">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function SessionCard({ s, userId, isPrivate }: { s: PlayerSession; userId: string | null; isPrivate: boolean | null }) {
  const [open, setOpen] = useState(false);
  const unscored = s.sends - s.scored;
  const id = `session-${sessionKey(s)}`;
  return (
    <li data-session={s.day} data-session-gym={s.gym} className="border-t border-hair">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="vekt-press flex min-h-11 w-full flex-col items-start gap-0.5 py-2 text-left">
        <span className="flex w-full items-baseline gap-3">
          <span className="text-[15px] font-semibold">{dayLabel(s.day)}</span>
          <span className="text-[15px] text-fg-muted">{gymInfo(s.gym).name}</span>
          <span className="ml-auto text-[15px] tabular-nums text-yours">+{s.xp} XP</span>
        </span>
        <span className="text-[15px]">{s.walls.join(', ')}</span>
        <span className="text-[15px] tabular-nums">
          {plural(s.sends, 'send')}
          {s.flashes > 0 ? ` · ${plural(s.flashes, 'flash', 'flashes')}` : ''}
        </span>
        {unscored > 0 ? <span className={note}>{unscored} not scored</span> : null}
      </button>
      {open ? (
        <ul id={id} data-session-climbs className="pb-2">
          {s.climbs.map((c) => (
            <li key={c.ascentId} className="flex min-h-11 items-center border-t border-hair pl-3 text-[15px]">
              {climbLine(c)}
            </li>
          ))}
        </ul>
      ) : null}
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
  if (q.data.sessions.length === 0) return <p className="text-[15px] leading-[1.4]">No sessions yet. Log a climb and it shows up here.</p>;
  return <SessionList sessions={q.data.sessions} />;
}

/** Strava's "This week": three numbers, then the weekly line. Quiet while loading; the list below shows any error. */
export function WeekSummary({ enabled }: { enabled: boolean }) {
  const q = useSessions(enabled);
  if (!q.data) return null;
  const t = thisWeek(q.data);
  const stats = [
    ['Sends', t.sends],
    ['Flashes', t.flashes],
    ['Sessions', t.sessions],
  ] as const;
  return (
    <section data-week-summary aria-label="This week" className="flex flex-col gap-2 border-t border-hair-strong pt-3">
      <h2 className="text-[17px] font-semibold">This week</h2>
      <dl className="grid grid-cols-3 gap-3">
        {stats.map(([label, n]) => (
          <div key={label} className="flex flex-col">
            <dt className="text-[13px] text-fg-muted">{label}</dt>
            <dd data-week-stat={label.toLowerCase()} className="text-[24px] leading-tight font-semibold tabular-nums">
              {n}
            </dd>
          </div>
        ))}
      </dl>
      <WeeklyLine weeks={q.data.weeks} />
    </section>
  );
}
