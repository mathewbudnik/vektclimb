// Wording, sorting and date ranges for the reports screen.
import type { SetterColor, SetterReportClimbs } from '@vekt/shared';
import type { Segment } from './SpreadChart';

export type ReportClimb = SetterReportClimbs['climbs'][number];
export type RangePreset = '8w' | '3m' | 'year';
// The Climbs tab's filter and sort live in @vekt/shared, so the tab's CSV runs the same code as the screen.
export { filterClimbs, sortClimbs, type QuickFilter, type SortKey } from '@vekt/shared';

/** How the climbers' grade sits against the setter's: "+1 harder than set", "−1 easier than set", "as set"; blank with no consensus. */
export function stiffnessLabel(n: number | null): string {
  if (n == null) return '';
  if (n === 0) return 'as set';
  return n > 0 ? `+${n} harder than set` : `−${-n} easier than set`;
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

/** A report row's paint for its swatch: the gym's colour by id; else the row's own name, hex and second hex (a retired or unlinked colour); undefined for no colour. */
export const paintOf = (colors: SetterColor[], row: { colorId: string | null; name: string | null; hex: string | null; hex2?: string | null }): Pick<SetterColor, 'name' | 'hex' | 'hex2'> | undefined =>
  colors.find((k) => k.id === row.colorId) ?? (row.name && row.hex ? { name: row.name, hex: row.hex, hex2: row.hex2 ?? null } : undefined);

/**
 * Each grade's live climbs by colour, for a tap on the phone's Spread chart: keyed as the spread's grades ("none" for no
 * grade), each list in the gym's colour order (its `sort`); colours the gym doesn't know (a climb from Plastic) come
 * after, by name.
 */
export function colourStacks(rows: Pick<ReportClimb, 'grade' | 'colorId' | 'colorName' | 'hex' | 'hex2'>[], colors: SetterColor[]): Record<string, Segment[]> {
  const rank = new Map(colors.map((c) => [c.id, c.sort]));
  const out: Record<string, Segment[]> = {};
  for (const r of rows) {
    const known = colors.find((c) => c.id === r.colorId);
    const key = known?.id ?? r.hex ?? 'none';
    const list = (out[r.grade == null ? 'none' : String(r.grade)] ??= []);
    const seg = list.find((s) => s.key === key);
    if (seg) seg.count += 1;
    else list.push({ key, name: known?.name ?? r.colorName ?? r.hex ?? 'no colour', hex: known?.hex ?? r.hex ?? '#888888', hex2: known ? known.hex2 : (r.hex2 ?? null), count: 1 });
  }
  const order = (s: Segment) => rank.get(s.key) ?? Number.MAX_SAFE_INTEGER;
  for (const list of Object.values(out)) list.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
  return out;
}

/** Climbs per grade, keyed as the spread's grades ("none" for no grade). */
export function gradeCounts(rows: Pick<ReportClimb, 'grade'>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = r.grade == null ? 'none' : String(r.grade);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}
