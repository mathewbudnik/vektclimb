// The glass feed (map-first FeedSheet, 2026-12-14): which feed cards it shows, how they group by day, and the words on
// its rows. Pure, so the rules are tested without a browser.
import { HOLD_PAINT, holdFamilyNamed, type FeedCard, type FeedPerson, type MilestoneCard, type SessionCard, type TogetherCard } from '@vekt/shared';
import { PARKED } from '../../parked';
import { dayKey, when } from '../time';

export type GlassCard = SessionCard | TogetherCard | MilestoneCard;

/**
 * The cards the glass feed shows: sessions, climbing together, and grade and level milestones, from you and the people
 * you follow. Left out: everyone else (crewmates you don't follow while crews are parked, and the gym's cards the
 * Following view falls back to when nobody you follow has posted), raids (the inbox has them, and their way back is the
 * old `?wall=` link), the gym's nights and new sets, your week (it carries the division), and promotions while
 * divisions are parked.
 */
export function glassCards(cards: readonly FeedCard[], meId: string | null, parked: { divisions: boolean } = PARKED): GlassCard[] {
  const known = (p: FeedPerson) => p.following || p.userId === meId;
  return cards.filter((c): c is GlassCard => {
    if (c.type === 'session') return c.own || known(c.person);
    if (c.type === 'together') return c.people.some((p) => known(p.person));
    if (c.type === 'milestone') return known(c.person) && !(parked.divisions && c.kind === 'promotion');
    return false;
  });
}

const DAY_MS = 86_400_000;

/** "Today", "Yesterday", "Thursday" within the week, else "4 Dec": the day a card falls on in the gym's timezone. */
export const dayLabel = (at: number, now: number, tz: string): string =>
  Math.round((dayKey(now, tz) - dayKey(at, tz)) / DAY_MS) <= 0 ? 'Today' : when(at, now, tz);

/** Items (newest first) in runs of one day each, in order. */
export function byDay<T extends { at: number }>(items: readonly T[], now: number, tz: string): { label: string; items: T[] }[] {
  const out: { label: string; items: T[] }[] = [];
  for (const it of items) {
    const label = dayLabel(it.at, now, tz);
    const last = out[out.length - 1];
    if (last && last.label === label) last.items.push(it);
    else out.push({ label, items: [it] });
  }
  return out;
}

/** A row's time: "2h ago" today (the day is in the caption above), the clock time on an earlier day. */
export function rowTime(at: number, now: number, tz: string): string {
  if (dayLabel(at, now, tz) === 'Today') return when(at, now, tz);
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(at).replace(/\s/g, ' ');
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "7 sends · hardest V5 · 2 flashes"; one send names its grade alone: "1 send · V5". */
export function sendsLine(s: { sends: number; hardest: string | null; flashes?: number }): string {
  const parts = [plural(s.sends, 'send')];
  if (s.hardest) parts.push(s.sends > 1 ? `hardest ${s.hardest}` : s.hardest);
  if (s.flashes) parts.push(plural(s.flashes, 'flash', 'flashes'));
  return parts.join(' · ');
}

/** "4 comments", or null with none. */
export const commentsLine = (n: number): string | null => (n > 0 ? plural(n, 'comment') : null);

/** "3 congratulated", or null with none. */
export const congratsLine = (n: number): string | null => (n > 0 ? `${n} congratulated` : null);

/** A hold colour as a hex: a hex as it is, a hold name ("Pink") as its family's paint, else null (no colour to show). */
export function holdHex(colour: string | null | undefined): string | null {
  if (!colour) return null;
  const c = colour.trim();
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^[0-9a-f]{6}$/i.test(c)) return `#${c}`;
  const family = holdFamilyNamed(c);
  return family ? HOLD_PAINT[family].fill : null;
}
