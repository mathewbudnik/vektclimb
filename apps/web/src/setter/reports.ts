// Wording, sorting and date ranges for the reports screen.
import type { SetterColor, SetterReportClimbs } from '@vekt/shared';

export type ReportClimb = SetterReportClimbs['climbs'][number];
export type SortKey = 'sends' | 'tries' | 'stiffness' | 'age' | 'grade';
export type QuickFilter = 'untried' | 'harder' | 'easier';
export type RangePreset = '8w' | '3m' | 'year';

/** How the climbers' grade sits against the setter's: "+1 harder than set", "−1 easier than set", "as set"; blank with no consensus. */
export function stiffnessLabel(n: number | null): string {
  if (n == null) return '';
  if (n === 0) return 'as set';
  return n > 0 ? `+${n} harder than set` : `−${-n} easier than set`;
}

const valueOf = (c: ReportClimb, key: SortKey): number | null => {
  switch (key) {
    case 'sends': return c.sends;
    case 'tries': return c.tries;
    case 'stiffness': return c.stiffness;
    case 'age': return c.ageDays;
    case 'grade': return c.grade;
  }
};

/** A sorted copy. Climbs with no value for the key (no grade, no consensus) come last either way; ties keep their order. */
export function sortClimbs(rows: ReportClimb[], key: SortKey, dir: 'asc' | 'desc'): ReportClimb[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = valueOf(a, key);
    const y = valueOf(b, key);
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return (x - y) * sign;
  });
}

export function filterClimbs(rows: ReportClimb[], filter: QuickFilter | null): ReportClimb[] {
  if (!filter) return rows;
  if (filter === 'untried') return rows.filter((c) => c.sends === 0 && c.tries === 0);
  return rows.filter((c) => (filter === 'harder' ? (c.stiffness ?? 0) > 0 : (c.stiffness ?? 0) < 0));
}

const shiftDay = (day: string, days: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** `from` and `to` (YYYY-MM-DD) for a preset ending on the gym's `today`. */
export function rangeOf(preset: RangePreset, today: string): { from: string; to: string } {
  if (preset === '8w') return { from: shiftDay(today, -55), to: today };
  if (preset === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const back = new Date(Date.UTC(y, m - 1 - 3, 1));
  const last = new Date(Date.UTC(back.getUTCFullYear(), back.getUTCMonth() + 1, 0)).getUTCDate();
  const from = `${back.getUTCFullYear()}-${String(back.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
  return { from, to: today };
}

/** A setter's three most-used style tags, biggest first (ties by tag name). */
export const topStyles = (styles: Record<string, number>): [string, number][] =>
  Object.entries(styles)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3);

/** A report row's paint for its swatch: the gym's colour by id (else by name), which carries a two-tone hold's second colour; else the row's own name and hex; undefined for no colour. */
export const paintOf = (colors: SetterColor[], row: { colorId?: string | null; name: string | null; hex: string | null }): Pick<SetterColor, 'name' | 'hex' | 'hex2'> | undefined =>
  colors.find((k) => (row.colorId ? k.id === row.colorId : k.name.toLowerCase() === row.name?.toLowerCase())) ??
  (row.name && row.hex ? { name: row.name, hex: row.hex, hex2: null } : undefined);
