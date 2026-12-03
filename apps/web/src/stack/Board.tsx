// The league board, modelled on Duolingo's Leagues tab (header, rule line, ranked rows, promotion and
// demotion zones, your row highlighted) with Strava's This week / Last week switch and pinned row.
import { divisionMeta, type GradeBadge, type LeagueBoard, type LeagueRow } from '@vekt/shared';
import { countdown } from '@vekt/engine';
import { Link } from '@tanstack/react-router';
import { Fragment } from 'react';
import { DivisionCrest } from './DivisionCrest';
import { MaterialCard } from './DivisionCard';
import { materialOf, tagClip } from './divisionMaterial';
import { PersonMenu } from '../safety/PersonMenu';
import { useNameFor } from '../safety/useNameFor';
import { zoneOf } from './model';

type Props = {
  board: LeagueBoard;
  week: 'this' | 'last';
  onWeek: (w: 'this' | 'last') => void;
  meId: string | null;
  signedOut: boolean;
  /** When the board was loaded, if the last refresh failed. */
  offlineSince: number | null;
  /** Phones: opens the floor stack in a sheet from the league card. */
  onLadder?: () => void;
};

/** First, second and third wear the metals of the first three divisions. */
const MEDAL = [materialOf(divisionMeta(2)), materialOf(divisionMeta(1)), materialOf(divisionMeta(0))];
const OUTCOME = { up: 'Up', stay: 'Stayed', down: 'Down' } as const;

function Grade({ grade }: { grade: GradeBadge }) {
  return (
    <span className="flex items-baseline gap-2 text-[13px]">
      <span data-grade title="Grade they send consistently" className="rounded-sm border border-hair-strong px-1.5 font-semibold tabular-nums">
        {grade.consistent == null ? 'New' : `V${grade.consistent}`}
      </span>
      {grade.hardest != null && <span className="text-fg-muted">Hardest V{grade.hardest}</span>}
    </span>
  );
}

function Row({ row, floor, me, week }: { row: LeagueRow; floor: number; me: boolean; week: 'this' | 'last' }) {
  const nameFor = useNameFor();
  const medal = row.rank <= 3 ? MEDAL[row.rank - 1] : undefined;
  const badgeFloor = row.maxFloor ?? floor;
  return (
    <div className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-3 py-2.5">
      <span className="grid size-8 place-items-center text-[15px] font-bold tabular-nums" aria-label={`Rank ${row.rank}`}>
        {medal ? (
          <span data-medal className="grid size-7 place-items-center text-[13px]" style={{ clipPath: tagClip(6), background: medal.face, color: medal.ink }}>
            {row.rank}
          </span>
        ) : (
          row.rank
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <DivisionCrest floor={badgeFloor} size={26} animated={false} />
          <span className="truncate text-[16px] font-semibold">{me ? `${nameFor(row.userId, row.displayName)} (you)` : nameFor(row.userId, row.displayName)}</span>
          {/* 44 px to tap, overhanging the name line so the row keeps its height. */}
          {!me && <PersonMenu userId={row.userId} name={nameFor(row.userId, row.displayName)} className="-my-2.5 -ml-2.5" />}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-3">
          <Grade grade={row.grade} />
          <span className="text-[13px] text-fg-muted tabular-nums">
            {row.sends} {row.sends === 1 ? 'send' : 'sends'}
          </span>
        </span>
      </span>
      <span className="flex flex-col items-end">
        <span className="text-[16px] font-bold tabular-nums">{row.veks} XP</span>
        {week === 'last' && row.result && (
          <span
            data-outcome
            className="text-[13px] font-semibold"
            style={{ color: row.result === 'up' ? 'var(--ink-yours-text)' : row.result === 'down' ? 'var(--ink-vermilion-text)' : 'var(--fg-muted)' }}
          >
            {OUTCOME[row.result]}
          </span>
        )}
      </span>
    </div>
  );
}

const EDGE = { up: 'var(--ink-cobalt)', down: 'var(--ink-vermilion)', safe: 'var(--hair-strong)' } as const;

/** XP against first place, along the row's foot with a 45° cut end, in the zone's ink. */
function XpBar({ share, color }: { share: number; color: string }) {
  return (
    <span data-xp-bar aria-hidden="true" className="absolute right-0 bottom-0 left-0 h-1 bg-hair">
      <span className="block h-full" style={{ width: `${share * 100}%`, background: color, clipPath: 'polygon(0 0, calc(100% - 4px) 0, 100% 100%, 0 100%)' }} />
    </span>
  );
}

function ZoneLine({ kind, children }: { kind: 'up' | 'down'; children: string }) {
  const color = kind === 'up' ? 'var(--ink-yours-text)' : 'var(--ink-vermilion-text)';
  return (
    <li data-zone={kind} className="flex items-center gap-3 py-1.5 text-[13px] font-semibold" style={{ color }}>
      <span aria-hidden="true" className="h-0.5 flex-1" style={{ background: kind === 'up' ? 'var(--ink-cobalt)' : 'var(--ink-vermilion)' }} />
      <span>{children}</span>
      <span aria-hidden="true" className="h-0.5 flex-1" style={{ background: kind === 'up' ? 'var(--ink-cobalt)' : 'var(--ink-vermilion)' }} />
    </li>
  );
}

/** The promote and drop rule in one line for the phone card: "Top 4 up to Platinum · bottom 3 down to Silver". */
function shortRule(up: number, next: string | undefined, down: number, below: string | undefined): string {
  const parts = [up > 0 && next ? `Top ${up} up to ${next}` : '', down > 0 && below ? `bottom ${down} down to ${below}` : ''].filter(Boolean);
  const line = parts.join(' · ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export function Board({ board, week, onWeek, meId, signedOut, offlineSince, onLadder }: Props) {
  const nameFor = useNameFor();
  const { floors, floor, rows, up, down, tierCounts } = board;
  const meta = divisionMeta(floor);
  const floorPop = tierCounts?.[floor];
  const name = floors[floor] ?? meta.name;
  const next = floors[floor + 1];
  const below = floors[floor - 1];
  const n = rows.length;
  const mineAt = rows.findIndex((r) => r.userId === meId);
  const mine = mineAt >= 0 ? rows[mineAt] : undefined;
  const ahead = mineAt > 0 ? rows[mineAt - 1] : undefined;
  const alone = n === 1;
  const best = rows.reduce((m, r) => Math.max(m, r.veks), 0);
  const left = Math.max(0, board.endsAt - Date.now());
  const rule = week === 'this' && !alone ? shortRule(up, next, down, below) : '';

  return (
    <div className="flex flex-col gap-2 lg:gap-3" data-board>
      {/* Phones: crest | name over days left | See the ladder, then the rule in one line. Desktop: crest | name over tagline | days left. */}
      <MaterialCard data-league-card meta={meta} cut={10} v={6} pad={onLadder ? '8px 12px 12px' : '12px 16px 16px'}>
        <div className="flex flex-col gap-1">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3">
          <span className="row-span-2 flex">
            <DivisionCrest floor={floor} size={onLadder ? 40 : 60} animated canvasFx />
          </span>
          <div className="min-w-0 lg:row-span-2">
            <h2 className="truncate text-[22px] leading-tight font-bold lg:text-[26px]">{name}</h2>
            <p className="mt-0.5 hidden text-[13px] tabular-nums lg:block" style={{ opacity: 0.82 }}>
              {[meta.tagline, floorPop != null ? `${floorPop} here` : ''].filter(Boolean).join(' · ')}
            </p>
          </div>
          {week === 'this' && (
            <span
              data-countdown
              className="col-start-2 row-start-2 text-[14px] font-semibold tabular-nums lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:ml-auto"
              style={{ opacity: 0.88 }}
            >
              {countdown(left)}
            </span>
          )}
          {onLadder && (
            <button type="button" data-see-ladder aria-haspopup="dialog" onClick={onLadder} className="vekt-press col-start-3 row-span-2 row-start-1 inline-flex min-h-11 items-center px-3.5 text-[14px] font-bold focus-visible:outline-offset-[-4px]" style={{ clipPath: tagClip(8), background: materialOf(meta).ink, color: meta.dark ? '#171326' : '#F4F3EE' }}>
              See the ladder
            </button>
          )}
        </div>
        {onLadder && rule && (
          <p data-rule-short className="text-[13px] font-medium lg:hidden">
            {rule}
          </p>
        )}
        </div>
      </MaterialCard>
      {week === 'this' && up > 0 && next && !alone && (
        <p data-rule className={`text-[15px] text-fg-muted ${onLadder ? 'hidden lg:block' : ''}`}>
          Top {up} go up to {next}
          {down > 0 && below ? `, bottom ${down} drop to ${below}` : ''}. Ties go to whoever got there first.
        </p>
      )}

      {/* A cut-corner switch: the frame is a hairline rim (outer clip) around the page colour (inner clip). */}
      <div className="bg-hair-strong p-px" style={{ clipPath: tagClip(10) }}>
      <div className="grid grid-cols-2 bg-bg p-0.5 text-[15px] font-semibold" role="group" aria-label="Week" style={{ clipPath: tagClip(9.5) }}>
        {(['this', 'last'] as const).map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={week === w}
            onClick={() => onWeek(w)}
            className={`vekt-press min-h-10 focus-visible:outline-offset-[-4px] ${week === w ? 'bg-fg text-bg' : 'text-fg'}`}
            style={week === w ? { clipPath: tagClip(8) } : undefined}
          >
            {w === 'this' ? 'This week' : 'Last week'}
          </button>
        ))}
      </div>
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
          // Last week's rows wear what happened; this week's, where they stand now.
          const going = week === 'last' ? (r.result === 'up' || r.result === 'down' ? r.result : 'safe') : zone;
          const edge = EDGE[going];
          return (
            <Fragment key={r.userId}>
              {!alone && down > 0 && r.rank === n - down + 1 && below && <ZoneLine kind="down">{`Bottom ${down} drop to ${below}`}</ZoneLine>}
              <li
                data-row={r.userId}
                data-rank={r.rank}
                data-me-row={me || undefined}
                data-zone-of={zone}
                data-going={going}
                className={`border-l-4 ${me ? 'sticky top-0 bottom-0 z-10 -mx-3 bg-tile pr-3 pl-2' : `relative -ml-3 pl-2 ${best > 0 ? '' : 'border-b border-b-hair last:border-b-0'}`}`}
                style={{ borderLeftColor: going === 'safe' ? (me ? 'var(--indigo)' : 'transparent') : edge }}
              >
                <Row row={r} floor={floor} me={me} week={week} />
                {best > 0 && !alone && <XpBar share={r.veks / best} color={me && going === 'safe' ? 'var(--indigo)' : edge} />}
                {me && week === 'this' && ahead && (
                  <p data-pass className="-mt-1.5 pb-2 pl-12 text-[13px] text-fg-muted">
                    {ahead.veks - r.veks + 1} XP to pass {nameFor(ahead.userId, ahead.displayName)}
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
