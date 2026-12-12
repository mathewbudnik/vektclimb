// One grouping of ascents into sessions (one climber, one gym, one gym-local day), shared by You and the feed.
import { LOG_REASONS, holdName, isGymSlug, pieceName, type GymSlug, type SessionClimb } from '@vekt/shared';
import { sentOnTry } from './projects';

export type SendRow = {
  id: string; userId: string; at: number; flash: 0 | 1; counts: 0 | 1; holdUntil: number | null; reason: string | null;
  label: string | null; color: string | null; grade: number | null; wall: string; wallId: string; slug: string; tz: string; xp: number;
  /** You's own sessions read these to say which try a send was; the feed leaves them out. */
  repeat?: 0 | 1; triesBefore?: number | null;
  /** S5: set for a spray send, which is outside the game and always shows. Its wall is already the label to print. */
  problemId?: string | null;
  /** 1 when the spray problem still opens (not deleted, hidden, held or unpublished, wall not retired); 0 otherwise. Null off a spray row. */
  problemAvailable?: number | null;
  /** The spray problem's name, only when the reader asked for a viewer who could open it. */
  problemName?: string | null;
};

export type GroupedClimb = SessionClimb & { gradeNum: number | null; color: string | null; wallId: string };
export type GroupedSession = {
  userId: string; gym: GymSlug; day: string; start: number; end: number; sends: number; flashes: number; scored: number; xp: number;
  walls: string[]; climbs: GroupedClimb[];
};

// One formatter per timezone: building an Intl formatter is slow, and the feed groups many climbers' rows.
const dayFormats = new Map<string, (ms: number) => string>();

export const localDay = (tz: string) => {
  let format = dayFormats.get(tz);
  if (!format) {
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    dayFormats.set(tz, (format = (ms: number) => fmt.format(ms)));
  }
  return format;
};

/** Newest day first, then latest send first. `scoredOnly` drops unscored sends before grouping. */
export function groupSessions(rows: SendRow[], opts: { now: number; scoredOnly: boolean }): GroupedSession[] {
  const byKey = new Map<string, GroupedSession>();
  for (const r of rows) {
    if (!isGymSlug(r.slug)) continue;
    const spray = r.problemId != null;
    const scored = spray || ((r.counts === 1 || r.reason === 'game_off') && (r.holdUntil === null || r.holdUntil <= opts.now));
    if (opts.scoredOnly && !scored) continue;
    const day = localDay(r.tz)(r.at);
    const wall = spray ? r.wall : pieceName(r.slug, r.wall);
    const reasonParsed = LOG_REASONS.find((x) => x === r.reason) ?? null;
    const climb: GroupedClimb = {
      ascentId: r.id,
      at: r.at,
      grade: r.label ?? '',
      hold: r.color ? holdName(r.color) : '',
      wall,
      flash: r.flash === 1,
      ...(r.triesBefore !== undefined ? { sentOnTry: sentOnTry(r.triesBefore, r.flash === 1, r.repeat === 1) } : {}),
      scored,
      reason: scored ? null : reasonParsed,
      gradeNum: r.grade,
      color: r.color,
      wallId: r.wallId,
      ...(spray ? { spray: { problemId: r.problemId!, problemAvailable: r.problemAvailable === 1 }, problemName: r.problemName ?? null } : {}),
    };
    const key = `${r.userId}|${r.slug}|${day}`;
    let s = byKey.get(key);
    if (!s) byKey.set(key, (s = { userId: r.userId, gym: r.slug, day, start: r.at, end: r.at, sends: 0, flashes: 0, scored: 0, xp: 0, walls: [], climbs: [] }));
    s.start = Math.min(s.start, r.at);
    s.end = Math.max(s.end, r.at);
    s.sends += 1;
    s.flashes += climb.flash ? 1 : 0;
    s.scored += scored ? 1 : 0;
    s.xp += r.xp;
    if (!s.walls.includes(wall)) s.walls.push(wall);
    s.climbs.push(climb);
  }
  return [...byKey.values()].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.end - a.end));
}
