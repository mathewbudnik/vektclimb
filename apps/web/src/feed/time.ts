// "Just now", "2h ago", "Yesterday", "Sunday", "24 Nov": a feed card's age, with days counted in the gym's own timezone.
const DAY_MS = 86_400_000;

export const dayKey = (ms: number, tz: string): number => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
  return Date.parse(`${p}T00:00:00Z`);
};

export function when(at: number, now: number, tz: string): string {
  const age = Math.max(0, now - at);
  const days = Math.round((dayKey(now, tz) - dayKey(at, tz)) / DAY_MS);
  if (days <= 0) return age < 60_000 ? 'Just now' : age < 3_600_000 ? `${Math.floor(age / 60_000)}m ago` : `${Math.floor(age / 3_600_000)}h ago`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' }).format(at);
  const day = new Intl.DateTimeFormat('en-US', { timeZone: tz, day: 'numeric' }).format(at);
  const month = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short' }).format(at);
  return `${day} ${month}`;
}
