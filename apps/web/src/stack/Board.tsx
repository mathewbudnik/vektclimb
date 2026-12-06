// The league board in the Strava pass: plain header, label-over-number stats, a goal line, underline
// week tabs and plain ranked rows. Stats and goal belong to the focused floor's this-week board
// (`current`); the list is the chosen week's board.
import { type LeagueBoard, type LeagueRow, gymInfo } from "@vekt/shared";
import { Link } from "@tanstack/react-router";
import { Fragment } from "react";
import { useGym } from "../gym/GymContext";
import { PersonMenu } from "../safety/PersonMenu";
import { useNameFor } from "../safety/useNameFor";
import { DivisionCrest } from "./DivisionCrest";
import { goalLine, ordinal, reachToNext, zoneOf, type Reach } from "./model";

type Props = {
  /** The chosen week: the list's rows. */
  board: LeagueBoard;
  /** The focused floor, this week: header, stats and goal. */
  current: LeagueBoard | undefined;
  week: "this" | "last";
  onWeek: (w: "this" | "last") => void;
  meId: string | null;
  signedOut: boolean;
  /** When the board was loaded, if the last refresh failed. */
  offlineSince: number | null;
  /** The header crest: opens the all-divisions sheet. */
  onDivisions: () => void;
};

const H = 3_600_000;
const DAY = 24 * H;
const OUTCOME = { up: "Up", stay: "Stayed", down: "Down" } as const;

/** "ends Thursday": the last day of the week, local. Under 6 hours left it is "ends tonight". */
export function endsLine(endsAt: number, now: number): string {
  if (endsAt - now < 6 * H) return "ends tonight";
  return `ends ${new Date(endsAt - 1).toLocaleDateString("en-US", { weekday: "long" })}`;
}

/** The third stat: whole days left, then hours, then "Tonight". */
export function daysLeftStat(msLeft: number): { label: string; value: string } {
  if (msLeft >= DAY)
    return { label: "Days left", value: String(Math.floor(msLeft / DAY)) };
  if (msLeft < 6 * H) return { label: "Ends", value: "Tonight" };
  return { label: "Hours left", value: String(Math.ceil(msLeft / H)) };
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase();
}

function Stat({
  label,
  value,
  ...rest
}: { label: string; value: string } & Record<`data-${string}`, boolean>) {
  return (
    <div>
      <span className="block text-[13px] text-fg-muted">{label}</span>
      <span className="text-[22px] font-semibold tabular-nums" {...rest}>
        {value}
      </span>
    </div>
  );
}

function Row({
  row,
  me,
  week,
  going,
  zone,
}: {
  row: LeagueRow;
  me: boolean;
  week: "this" | "last";
  going: string;
  zone: string;
}) {
  const nameFor = useNameFor();
  const name = nameFor(row.userId, row.displayName);
  const g = row.grade.consistent;
  const sends = `${row.sends} ${row.sends === 1 ? "send" : "sends"}`;
  return (
    <li
      data-row={row.userId}
      data-rank={row.rank}
      data-me-row={me || undefined}
      data-zone-of={zone}
      data-going={going}
      className={`grid grid-cols-[28px_36px_1fr_auto_auto] items-center gap-3 border-t px-4 py-2.5 first:border-t-0 ${
        me
          ? "sticky top-0 bottom-0 z-10 border-t-transparent bg-[var(--yours-tint)]"
          : "border-hair"
      }`}
    >
      <span
        className={`text-center text-[15px] tabular-nums ${me ? "text-yours" : "text-fg-muted"}`}
        aria-label={`Rank ${row.rank}`}
      >
        {row.rank}
      </span>
      <span
        aria-hidden="true"
        className={`grid size-9 place-items-center rounded-full text-[13px] font-semibold ${me ? "bg-indigo text-white" : "bg-tile text-fg-muted"}`}
      >
        {initials(name)}
      </span>
      <span className="min-w-0">
        <span
          className={`block truncate text-[15px] font-semibold ${me ? "text-yours" : ""}`}
        >
          {name}
        </span>
        <span className="block truncate text-[13px] text-fg-muted tabular-nums">
          {g == null ? sends : `V${g} · ${sends}`}
        </span>
      </span>
      <span className="text-right">
        <span className="block text-[15px] font-semibold tabular-nums">
          {row.veks} XP
        </span>
        {week === "last" && row.result && (
          <span data-outcome className="block text-[13px] text-fg-muted">
            {OUTCOME[row.result]}
          </span>
        )}
      </span>
      {/* A fixed 44 px column keeps every row aligned, with or without the menu. */}
      <span className="-mr-2 grid size-11 place-items-center">
        {!me && <PersonMenu userId={row.userId} name={name} />}
      </span>
    </li>
  );
}

function ZoneLine({
  kind,
  children,
}: {
  kind: "up" | "down";
  children: string;
}) {
  return (
    <li
      data-zone={kind}
      className={`border-t border-hair px-4 py-2 text-[13px] font-medium ${kind === "up" ? "text-yours" : ""}`}
      style={
        kind === "down" ? { color: "var(--ink-vermilion-text)" } : undefined
      }
    >
      {children}
    </li>
  );
}

export function Board({
  board,
  current,
  week,
  onWeek,
  meId,
  signedOut,
  offlineSince,
  onDivisions,
}: Props) {
  const { slug } = useGym();
  const { floors, floor, rows, up, down } = board;
  const name = floors[floor] ?? "Bronze";
  const next = floors[floor + 1];
  const below = floors[floor - 1];
  const n = rows.length;
  const alone = n === 1;
  const mineHere = rows.find((r) => r.userId === meId);

  // The header is the focused floor this week. Until that board arrives it borrows the list's; no stats or goal then.
  const head = current ?? board;
  const focusName = head.floors[head.floor] ?? name;
  const elsewhere = head.floor !== floor;
  const now = Date.now();
  const days = daysLeftStat(Math.max(0, (current?.endsAt ?? now) - now));
  const myCurrent = current?.rows.find((r) => r.userId === meId);

  // The goal only has numbers on your own floor. Elsewhere, or with no row, it is the rule.
  let goal: ReturnType<typeof goalLine> | null = null;
  if (!signedOut && current) {
    const nextFloor = current.floors[current.floor + 1];
    const reach: Reach = myCurrent
      ? reachToNext(current, meId, current.floor, current.floors)
      : nextFloor
        ? { kind: "rule", next: nextFloor, up: current.up }
        : { kind: "top" };
    goal = goalLine(reach, current.up, myCurrent?.veks ?? 0);
  }

  return (
    <div data-board>
      <div className="flex items-center gap-3 px-4 pt-3.5 pb-1">
        <button
          type="button"
          data-divisions-open
          aria-haspopup="dialog"
          aria-label="All divisions"
          onClick={onDivisions}
          className="vekt-press grid size-11 shrink-0 place-items-center"
        >
          <DivisionCrest floor={head.floor} size={44} animated={false} />
        </button>
        <div className="min-w-0">
          <h2 className="truncate text-[22px] leading-tight font-semibold">
            {focusName} League
          </h2>
          {current && (
            <p className="mt-0.5 truncate text-[14px] text-fg-muted">
              {gymInfo(slug).name} · {endsLine(current.endsAt, now)}
            </p>
          )}
        </div>
      </div>

      {current && (
        <div className="grid grid-cols-3 px-4 pt-4 pb-1.5">
          {myCurrent ? (
            <>
              <Stat label="Your rank" value={ordinal(myCurrent.rank)} />
              <Stat label="This week" value={`${myCurrent.veks} XP`} />
            </>
          ) : (
            <Stat label="Climbers" value={String(current.rows.length)} />
          )}
          <Stat label={days.label} value={days.value} data-countdown />
        </div>
      )}

      {!current ? null : signedOut ? (
        <div data-join className="px-4 pt-2.5 pb-4.5">
          <p className="mb-3.5 text-[14px] text-fg-muted">
            Every send scores XP. Climb this week to join the {focusName}{" "}
            League.
          </p>
          <Link to="/onboarding" className="vekt-cta w-full">
            Sign in to join
          </Link>
        </div>
      ) : (
        goal && (
          <div data-goal className="px-4 pt-2.5 pb-4.5">
            <div className="flex justify-between gap-3 text-[14px]">
              <span className="min-w-0 truncate font-semibold">
                {goal.lead}
              </span>
              {goal.aside && (
                <span className="shrink-0 truncate text-fg-muted">
                  {goal.aside}
                </span>
              )}
            </div>
            {goal.bar != null && (
              <div className="mt-2 h-1 overflow-hidden rounded-sm bg-hair">
                <div
                  data-goal-bar
                  className="h-full rounded-sm bg-indigo [:root[data-theme=dark]_&]:bg-yours"
                  style={{ width: `${goal.bar * 100}%` }}
                />
              </div>
            )}
          </div>
        )
      )}

      <div aria-hidden="true" className="h-2 bg-tile" />

      <div role="group" aria-label="Week" className="flex border-b border-hair">
        {(["this", "last"] as const).map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={week === w}
            onClick={() => onWeek(w)}
            className={`vekt-press flex-1 border-b-2 pt-[13px] pb-[11px] text-[15px] ${week === w ? "border-indigo font-semibold text-fg" : "border-transparent font-medium text-fg-muted"}`}
          >
            {w === "this" ? "This week" : "Last week"}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1 px-4 empty:hidden">
        {offlineSince != null && (
          <p data-offline className="pt-3 text-[13px] text-fg-muted">
            Offline. Board from{" "}
            {new Date(offlineSince).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })}
            .
          </p>
        )}
        {week === "this" && alone && mineHere && (
          <p className="pt-3 text-[15px] text-fg-muted">
            Just you on {name} this week
          </p>
        )}
        {week === "this" && mineHere && mineHere.veks === 0 && (
          <p className="pt-3 text-[15px] text-fg-muted">
            Log a climb to get on the board
          </p>
        )}
        {n === 0 && (
          <p className="pt-3 text-[15px] text-fg-muted">
            {week === "last"
              ? `Nobody played ${name} last week`
              : `Nobody on ${name} yet this week`}
          </p>
        )}
      </div>

      {n > 0 && (
        <h3 className="px-4 pt-4 pb-1.5 text-[15px] font-semibold">
          {`${n === 1 ? "1 climber" : `${n} climbers`}${elsewhere ? ` in ${name}` : ""}`}
        </h3>
      )}

      <ol>
        {rows.map((r) => {
          const zone = alone ? "safe" : zoneOf(r.rank, n, up, down);
          // Last week's rows wear what happened; this week's, where they stand now.
          const going =
            week === "last"
              ? r.result === "up" || r.result === "down"
                ? r.result
                : "safe"
              : zone;
          return (
            <Fragment key={r.userId}>
              {week === "this" &&
                n > 1 &&
                down > 0 &&
                below &&
                r.rank === n - down + 1 && (
                  <ZoneLine kind="down">{`Bottom ${down} drop to ${below}`}</ZoneLine>
                )}
              <Row
                row={r}
                me={r.userId === meId}
                week={week}
                going={going}
                zone={zone}
              />
              {week === "this" &&
                n > 1 &&
                up > 0 &&
                next &&
                up < n &&
                r.rank === up && (
                  <ZoneLine kind="up">{`Top ${up} move up to ${next}`}</ZoneLine>
                )}
            </Fragment>
          );
        })}
      </ol>

      {n > 1 && (
        <p className="border-t border-hair px-4 py-3.5 text-[13px] text-fg-muted">
          Ties go to whoever got there first.
        </p>
      )}
    </div>
  );
}
