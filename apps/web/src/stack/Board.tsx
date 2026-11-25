// The league board, modelled on Duolingo's Leagues tab (header, rule line, ranked rows, promotion and
// demotion zones, your row highlighted) with Strava's This week / Last week switch and pinned row.
import type { GradeBadge, LeagueBoard, LeagueRow } from '@vekt/shared';
import { countdown } from '@vekt/engine';
import { Link } from '@tanstack/react-router';
import { Fragment } from 'react';
import { zoneOf } from './model';

type Props = {
  board: LeagueBoard;
  week: 'this' | 'last';
  onWeek: (w: 'this' | 'last') => void;
  meId: string | null;
  signedOut: boolean;
  /** When the board was loaded, if the last refresh failed. */
  offlineSince: number | null;
};

const MEDAL = ['#E0A800', '#9AA0A6', '#B87333'];
const OUTCOME = { up: 'Up', stay: 'Stayed', down: 'Down' } as const;

function Grade({ grade }: { grade: GradeBadge }) {
  return (
    <span className="flex items-baseline gap-2 text-[13px]">
      <span data-grade className="rounded-sm border border-hair-strong px-1.5 font-semibold tabular-nums">
        {grade.consistent == null ? 'New' : `V${grade.consistent}`}
      </span>
      {grade.hardest != null && <span className="text-fg-muted">Hardest V{grade.hardest}</span>}
    </span>
  );
}

function Row({ row, me, week }: { row: LeagueRow; me: boolean; week: 'this' | 'last' }) {
  const medal = row.rank <= 3 ? MEDAL[row.rank - 1] : undefined;
  return (
    <div className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-3 py-2.5">
      <span className="grid size-8 place-items-center text-[15px] font-bold tabular-nums" aria-label={`Rank ${row.rank}`}>
        {medal ? (
          <span data-medal className="grid size-7 place-items-center rounded-full text-[13px] text-white" style={{ background: medal }}>
            {row.rank}
          </span>
        ) : (
          row.rank
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[16px] font-semibold">{me ? `${row.displayName} (you)` : row.displayName}</span>
        <span className="flex flex-wrap items-baseline gap-x-3">
          <Grade grade={row.grade} />
          <span className="text-[13px] text-fg-muted tabular-nums">
            {row.sends} {row.sends === 1 ? 'send' : 'sends'}
          </span>
        </span>
      </span>
      <span className="flex flex-col items-end">
        <span className="text-[16px] font-bold tabular-nums">{row.veks} veks</span>
        {week === 'last' && row.result && (
          <span
            data-outcome
            className="text-[13px] font-semibold"
            style={{ color: row.result === 'up' ? 'var(--ink-cobalt)' : row.result === 'down' ? 'var(--ink-vermilion-text)' : 'var(--fg-muted)' }}
          >
            {OUTCOME[row.result]}
          </span>
        )}
      </span>
    </div>
  );
}

function ZoneLine({ kind, children }: { kind: 'up' | 'down'; children: string }) {
  const color = kind === 'up' ? 'var(--ink-cobalt)' : 'var(--ink-vermilion-text)';
  return (
    <li data-zone={kind} className="flex items-center gap-3 py-1.5 text-[13px] font-semibold" style={{ color }}>
      <span aria-hidden="true" className="h-0.5 flex-1" style={{ background: kind === 'up' ? 'var(--ink-cobalt)' : 'var(--ink-vermilion)' }} />
      <span>{children}</span>
      <span aria-hidden="true" className="h-0.5 flex-1" style={{ background: kind === 'up' ? 'var(--ink-cobalt)' : 'var(--ink-vermilion)' }} />
    </li>
  );
}

export function Board({ board, week, onWeek, meId, signedOut, offlineSince }: Props) {
  const { floors, floor, rows, up, down } = board;
  const name = floors[floor] ?? '';
  const next = floors[floor + 1];
  const below = floors[floor - 1];
  const n = rows.length;
  const mineAt = rows.findIndex((r) => r.userId === meId);
  const mine = mineAt >= 0 ? rows[mineAt] : undefined;
  const ahead = mineAt > 0 ? rows[mineAt - 1] : undefined;
  const alone = n === 1;
  const left = Math.max(0, board.endsAt - Date.now());

  return (
    <div className="flex flex-col gap-3" data-board>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-bold lg:text-[28px]">{name} league</h2>
        {week === 'this' && (
          <span data-countdown className="text-[15px] font-medium text-fg-muted tabular-nums">
            {countdown(left)}
          </span>
        )}
      </div>
      {week === 'this' && up > 0 && next && !alone && (
        <p data-rule className="-mt-2 text-[15px] text-fg-muted">
          Top {up} go up to {next}
        </p>
      )}

      <div className="grid grid-cols-2 rounded-full border border-hair-strong p-0.5 text-[15px] font-semibold" role="group" aria-label="Week">
        {(['this', 'last'] as const).map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={week === w}
            onClick={() => onWeek(w)}
            className={`vekt-press min-h-10 rounded-full ${week === w ? 'bg-fg text-bg' : 'text-fg'}`}
          >
            {w === 'this' ? 'This week' : 'Last week'}
          </button>
        ))}
      </div>

      {offlineSince != null && (
        <p data-offline className="text-[13px] text-fg-muted">
          Offline. Board from {new Date(offlineSince).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
        </p>
      )}
      {signedOut && (
        <p className="flex flex-wrap items-baseline gap-x-3 text-[15px]">
          <span>Log a climb to join the league</span>
          <Link to="/onboarding" className="vekt-press inline-flex min-h-11 items-center font-medium underline underline-offset-4">
            Sign in
          </Link>
        </p>
      )}
      {week === 'this' && alone && mine && <p className="text-[15px] text-fg-muted">Just you on {name} this week</p>}
      {week === 'this' && mine && mine.veks === 0 && <p className="text-[15px] text-fg-muted">Log a climb to get on the board</p>}
      {n === 0 && <p className="text-[15px] text-fg-muted">{week === 'last' ? `Nobody played ${name} last week` : `Nobody on ${name} yet this week`}</p>}

      <ol className="flex flex-col">
        {rows.map((r) => {
          const me = r.userId === meId;
          const zone = alone ? 'safe' : zoneOf(r.rank, n, up, down);
          return (
            <Fragment key={r.userId}>
              {!alone && down > 0 && r.rank === n - down + 1 && below && <ZoneLine kind="down">{`Bottom ${down} drop to ${below}`}</ZoneLine>}
              <li
                data-row={r.userId}
                data-rank={r.rank}
                data-me-row={me || undefined}
                data-zone-of={zone}
                className={me ? 'sticky top-0 bottom-0 z-10 -mx-3 rounded-md bg-[color-mix(in_oklab,var(--ink-cobalt)_10%,var(--bg))] px-3' : 'border-b border-hair last:border-b-0'}
              >
                <Row row={r} me={me} week={week} />
                {me && week === 'this' && ahead && (
                  <p data-pass className="-mt-1.5 pb-2 pl-12 text-[13px] text-fg-muted">
                    {ahead.veks - r.veks + 1} veks to pass {ahead.displayName}
                  </p>
                )}
              </li>
              {!alone && up > 0 && r.rank === up && next && r.rank < n && <ZoneLine kind="up">{`Top ${up} go up to ${next}`}</ZoneLine>}
            </Fragment>
          );
        })}
      </ol>
    </div>
  );
}
