// Plain words for the reset: the warning before a new photo goes live, Past versions, the old problem line and the hold use heatmap.
// Dates are in the gym's time zone, like S5's grade history. No game wording, and nothing about being late or overdue.
import { GYM_TZ } from '../feed/cards/parts';

const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

function parts(at: number): { day: string; month: string; year: string } {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: GYM_TZ, day: 'numeric', month: 'short', year: 'numeric' }).formatToParts(at);
  const part = (t: string) => f.find((p) => p.type === t)?.value ?? '';
  return { day: part('day'), month: part('month'), year: part('year') };
}

/** `3 Dec 2026`. */
export const dayLine = (at: number): string => {
  const p = parts(at);
  return `${p.day} ${p.month} ${p.year}`;
};

/** `3 Nov to 1 Dec 2026`; both years are printed when they differ. */
export function rangeLine(from: number, to: number): string {
  const a = parts(from);
  const b = parts(to);
  return `${a.day} ${a.month}${a.year === b.year ? '' : ` ${a.year}`} to ${dayLine(to)}`;
}

// The reset warning.
export const publishAndReset = 'Publish and reset';
export const cancel = 'Cancel';

/** The warning's lines, the wall's name first. Parts with nothing in them are left out. */
export function resetWarning(wall: string, r: { problems: number; sends: number; drafts: number }): string[] {
  const lines = [`Publishing this photo resets ${wall}.`];
  if (r.problems > 0) {
    const one = r.problems === 1;
    const sends = r.sends === 0 ? '' : `, with ${one ? 'its' : 'their'} ${plural(r.sends, 'logged send')}`;
    lines.push(`${plural(r.problems, 'problem')} on the current photo ${one ? 'moves' : 'move'} to Past versions${sends}. Climbers can still open and log ${one ? 'it' : 'them'} there.`);
  }
  if (r.drafts > 0) lines.push(`${plural(r.drafts, 'draft')} on the current photo can't be published after this.`);
  lines.push("Holds need marking again on the new photo, unless you copy them from the last photo. This can't be undone.");
  return lines;
}

// Past versions.
export const pastLink = (n: number): string => `Past versions (${n})`;
export const pastTitle = 'Past versions';
export const pastEmpty = 'This wall has no past versions with problems.';
export const pastMissing = "This past version isn't available.";
export const backToWall = 'Back to the wall';

type Row = { version: number; publishedAt: number; replacedAt: number | null; current: boolean; problemCount: number };
export function pastRow(r: Row): string {
  const { title, sub } = pastRowParts(r);
  return `${title} · ${sub}`;
}

/** pastRow's words as a row's title and its quiet line (the map-first rows). */
export function pastRowParts(r: Row): { title: string; sub: string } {
  const n = r.problemCount === 0 ? 'No problems' : plural(r.problemCount, 'problem');
  const when = r.current || r.replacedAt === null ? 'Now' : rangeLine(r.publishedAt, r.replacedAt);
  return { title: `Photo ${r.version}`, sub: `${when} · ${n}` };
}

export const pastPhotoTitle = (from: number, to: number): string => `Photo from ${rangeLine(from, to)}`;
export const pastPhotoNote = (to: number): string => `The wall was reset on ${dayLine(to)}. These problems are kept as they were set.`;
export const pastAlt = (wall: string, from: number, to: number): string => `Photo of ${wall} from ${rangeLine(from, to)}`;

// A problem on an old photo.
export const oldProblemLine = (replacedAt: number | null): string =>
  `This problem is on the wall's photo from before the reset${replacedAt === null ? '' : ` on ${dayLine(replacedAt)}`}. Its holds may have changed since.`;
export const seeWallNow = 'See the wall now';
export const oldDraftLine = "This draft is on the photo from before the reset, so it can't be published. You can still edit its text or delete it.";

// The hold use heatmap (staff).
export const showHoldUse = 'Show hold use';
export const hideHoldUse = 'Hide hold use';
export const legendTitle = 'Problems using each hold';
export const heatLegend = ['None', '1–2', '3–5', '6–10', '11 or more'] as const;
export const heatLoading = 'Loading hold use';
export const heatError = "Couldn't load hold use.";
export const heatTryAgain = 'Try again';
export const showThese = 'Show these problems';

const ROLES = ['start', 'hand', 'foot', 'finish'] as const;
/** The readout for one hold: its counts as a start, hand, foot and finish, or null for a hold nobody uses. */
export function heatReadout(roles: readonly [number, number, number, number] | null): string {
  if (!roles) return 'Not in any published problem.';
  const n = roles.reduce((a, b) => a + b, 0);
  if (n === 0) return 'Not in any published problem.';
  const said = ROLES.flatMap((r, i) => (roles[i]! > 0 ? [`${roles[i]} ${r}`] : []));
  return `In ${plural(n, 'problem')}: ${said.join(', ')}.`;
}

export function heatSummary(holds: number, unused: number, max: number): string {
  if (holds === 0) return 'No holds are marked on this photo.';
  const parts = [`${plural(holds, 'hold')}.`];
  if (unused > 0) parts.push(`${unused === 1 ? '1 is' : `${unused} are`} not in any published problem.`);
  if (max > 0) parts.push(`The most used is in ${plural(max, 'problem')}.`);
  return parts.join(' ');
}
