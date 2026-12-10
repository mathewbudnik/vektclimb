// K24: the rules for importing a past logbook from CSV. Shared so the web preview and the worker agree on every rule.
// It decodes nothing and hashes nothing: the worker turns `rowKeySource` into a SHA-256 key.
import { parseCsv } from './csvParse';
import { NOTE_MAX } from './tags';

export const IMPORT_COLUMNS = ['date', 'grade', 'result', 'stars', 'note'] as const;
export const IMPORT_MAX_BYTES = 262_144;
export const IMPORT_MAX_ROWS = 2_000;
export const IMPORTED_MAX = 10_000;
export const IMPORTS_PER_HOUR = 5;
export const IMPORT_EARLIEST = '1990-01-01';
export const IMPORT_ERRORS_SHOWN = 20;

const MAX_CELL = 2_000;
const MAX_GRADE = 17;

type ImportColumn = (typeof IMPORT_COLUMNS)[number];

/** `n` is the 1-based occurrence of this (day, grade, flash) within the file. */
export type ImportRow = {
  line: number;
  day: string;
  gradeLabel: string;
  gradeNumeric: number;
  flash: boolean;
  stars: number | null;
  note: string | null;
  n: number;
};
export type RowError = { line: number; column: ImportColumn | null; message: string };

export type LogbookResult =
  | { ok: true; rows: ImportRow[]; errors: RowError[] }
  | { ok: false; error: 'empty' | 'bad_header' | 'too_many_rows' | 'parse'; line?: number; message: string };

const PARSE_MESSAGES = {
  unclosed_quote: 'A quote is never closed',
  stray_quote: 'A quote is in the wrong place. Put cells that hold quotes or commas inside double quotes',
  cell_too_long: 'A cell is longer than 2,000 characters',
} as const;

const isBlank = (cells: string[]) => cells.every((c) => c.trim() === '');

const isRealDay = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

const readDay = (raw: string, today: string): { day: string } | { message: string } => {
  const m = /^(\d{4})([-/])(\d{2})\2(\d{2})$/.exec(raw);
  if (!m || !isRealDay(Number(m[1]), Number(m[3]), Number(m[4]))) return { message: 'Write dates as 2024-03-15' };
  const day = `${m[1]}-${m[3]}-${m[4]}`;
  if (day < IMPORT_EARLIEST) return { message: `Dates start at ${IMPORT_EARLIEST}` };
  if (day > today) return { message: 'This date is in the future' };
  return { day };
};

const readGrade = (raw: string): { label: string; numeric: number } | null => {
  const digits = /^V(B|\d{1,2})$/i.exec(raw)?.[1];
  if (digits === undefined) return null;
  if (digits.toUpperCase() === 'B') return { label: 'VB', numeric: 0 };
  const numeric = Number(digits);
  return numeric > MAX_GRADE ? null : { label: `V${numeric}`, numeric };
};

const badHeader = (message: string, line: number): LogbookResult => ({ ok: false, error: 'bad_header', line, message });

/** `today` is YYYY-MM-DD on the home gym's clock. Rows with problems are reported in `errors` and left out of `rows`. */
export const readLogbook = (text: string, today: string): LogbookResult => {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const parsed = parseCsv(body, { maxRows: IMPORT_MAX_ROWS + 1, maxCell: MAX_CELL });
  if (!parsed.ok) {
    if (parsed.error === 'too_many_rows') {
      return { ok: false, error: 'too_many_rows', line: parsed.line, message: `Files can hold up to ${IMPORT_MAX_ROWS.toLocaleString('en-US')} climbs` };
    }
    return { ok: false, error: 'parse', line: parsed.line, message: `Line ${parsed.line}: ${PARSE_MESSAGES[parsed.error]}` };
  }

  const records = parsed.rows.filter((r) => !isBlank(r.cells));
  const [header, ...data] = records;
  if (!header || data.length === 0) return { ok: false, error: 'empty', message: 'This file has no climbs in it' };
  if (data.length > IMPORT_MAX_ROWS) {
    return { ok: false, error: 'too_many_rows', line: data[IMPORT_MAX_ROWS]?.line, message: `Files can hold up to ${IMPORT_MAX_ROWS.toLocaleString('en-US')} climbs` };
  }

  const names = header.cells.map((c) => c.trim().toLowerCase());
  const at: Partial<Record<ImportColumn, number>> = {};
  for (const [i, name] of names.entries()) {
    if (!(IMPORT_COLUMNS as readonly string[]).includes(name)) {
      return badHeader(`Column \`${name || '(blank)'}\` isn't in the template`, header.line);
    }
    if (at[name as ImportColumn] !== undefined) return badHeader(`Column \`${name}\` appears twice`, header.line);
    at[name as ImportColumn] = i;
  }
  for (const need of ['date', 'grade'] as const) {
    if (at[need] === undefined) return badHeader(`Column \`${need}\` is missing`, header.line);
  }

  const rows: ImportRow[] = [];
  const errors: RowError[] = [];
  const seen = new Map<string, number>();
  for (const rec of data) {
    const cell = (col: ImportColumn) => (at[col] === undefined ? '' : (rec.cells[at[col]] ?? '').trim());
    const bad: RowError[] = [];
    const fail = (column: ImportColumn | null, message: string) => bad.push({ line: rec.line, column, message });

    if (rec.cells.slice(names.length).some((c) => c.trim() !== '')) fail(null, 'This row has more cells than the header');

    const rawDate = cell('date');
    const date = rawDate === '' ? { message: 'Date is blank' } : readDay(rawDate, today);
    if ('message' in date) fail('date', date.message);

    const rawGrade = cell('grade');
    const grade = readGrade(rawGrade);
    if (!grade) fail('grade', rawGrade === '' ? 'Grade is blank' : 'Use V grades, V0 to V17');

    const rawResult = cell('result').toLowerCase();
    if (!['', 'send', 'flash'].includes(rawResult)) fail('result', 'Only sends can be imported: write send or flash');

    const rawStars = cell('stars');
    if (rawStars !== '' && !/^[1-5]$/.test(rawStars)) fail('stars', 'Stars are a whole number from 1 to 5');

    const note = cell('note');
    if (note.length > NOTE_MAX) fail('note', `Notes can be up to ${NOTE_MAX} characters`);

    if (bad.length > 0 || 'message' in date || !grade) {
      errors.push(...bad);
      continue;
    }
    const flash = rawResult === 'flash';
    const key = `${date.day}|${grade.label}|${flash ? 'f' : 's'}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    rows.push({
      line: rec.line,
      day: date.day,
      gradeLabel: grade.label,
      gradeNumeric: grade.numeric,
      flash,
      stars: rawStars === '' ? null : Number(rawStars),
      note: note === '' ? null : note,
      n,
    });
  }
  return { ok: true, rows, errors };
};

/** The worker hashes this with SHA-256 (hex) into `imported_sends.row_key`. Stars and note are not part of it. */
export const rowKeySource = (r: ImportRow): string => `${r.day}|${r.gradeLabel}|${r.flash ? 'f' : 's'}|${r.n}`;
