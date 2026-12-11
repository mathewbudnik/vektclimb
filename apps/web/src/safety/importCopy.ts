// K24: the plain lines for importing a past logbook (Settings) and listing imported days (You). No game words.
import type { ImportedClimb, ImportedDay, ImportPreview } from '@vekt/shared';

const FALLBACK = 'Couldn’t import. Try again.';

const LINES: Record<string, string> = {
  too_large: 'That file is over 256 KB.',
  too_many_rows: 'That file has more than 2,000 climbs. Split it into smaller files.',
  not_text: 'That isn’t a CSV text file. Save it as CSV (UTF-8).',
  empty: 'That file has no climbs in it.',
  rate_limited: 'Too many imports this hour. Try again later.',
  suspended: 'Imports are off while your account is suspended.',
};

/** The line for a failed preview or commit: `Error(code)`, with the server's JSON body on `cause`. */
export function importErrorLine(err: unknown): string {
  if (!(err instanceof Error)) return FALLBACK;
  if (err.message === 'bad_header') {
    const message = (err.cause as { message?: unknown } | null | undefined)?.message;
    return typeof message === 'string' && message ? message : 'That file doesn’t match the template.';
  }
  return LINES[err.message] ?? FALLBACK;
}

const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;

/** "212 climbs to add · 3 already imported · 2 rows with problems"; the last two parts only when above zero. */
export function previewLine(p: Pick<ImportPreview, 'toAdd' | 'alreadyImported' | 'errorCount'>): string {
  return [
    `${n(p.toAdd, 'climb')} to add`,
    p.alreadyImported > 0 ? `${p.alreadyImported.toLocaleString('en-US')} already imported` : '',
    p.errorCount > 0 ? (p.errorCount === 1 ? '1 row with a problem' : `${p.errorCount.toLocaleString('en-US')} rows with problems`) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export const importRowProblem = (e: { line: number; message: string }) => `Line ${e.line}: ${e.message}`;

const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "12 Dec 2026 · 212 climbs", for a past import in the list. */
export const importRowLabel = (at: number, added: number) => `${WHEN.format(new Date(at))} · ${n(added, 'climb')}`;

/** "5 climbs, 2 flashes, hardest V5" */
export const importDayLine = (d: Pick<ImportedDay, 'sends' | 'flashes' | 'hardest'>) =>
  [n(d.sends, 'climb'), n(d.flashes, 'flash', 'flashes'), d.hardest ? `hardest ${d.hardest}` : ''].filter(Boolean).join(', ');

/** "V5 · Flash · ★4 · note" */
export const importClimbLine = (c: Pick<ImportedClimb, 'grade' | 'flash' | 'stars' | 'note'>) =>
  [c.grade, c.flash ? 'Flash' : '', c.stars ? `★${c.stars}` : '', c.note ?? ''].filter(Boolean).join(' · ');
