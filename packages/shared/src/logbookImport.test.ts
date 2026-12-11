// K24: row rules for the past-logbook import.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  IMPORT_COLUMNS,
  IMPORT_EARLIEST,
  IMPORT_ERRORS_SHOWN,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  IMPORTED_MAX,
  IMPORTS_PER_HOUR,
  readLogbook,
  rowKeySource,
} from './logbookImport';
import { NOTE_MAX } from './tags';

const TODAY = '2026-12-10';
const H = 'date,grade,result,stars,note';
const read = (text: string, today = TODAY) => readLogbook(text, today);
const ok = (text: string) => {
  const r = read(text);
  if (!r.ok) throw new Error(`readLogbook failed: ${r.error} ${r.message}`);
  return r;
};
const oneError = (row: string) => {
  const r = ok(`${H}\n${row}`);
  expect(r.rows).toEqual([]);
  expect(r.errors).toHaveLength(1);
  return r.errors[0]!;
};

describe('constants', () => {
  it('match the plan', () => {
    expect(IMPORT_COLUMNS).toEqual(['date', 'grade', 'result', 'stars', 'note']);
    expect([IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, IMPORTED_MAX, IMPORTS_PER_HOUR, IMPORT_EARLIEST, IMPORT_ERRORS_SHOWN]).toEqual([
      262_144, 2_000, 10_000, 5, '1990-01-01', 20,
    ]);
  });
});

describe('readLogbook: good files', () => {
  it('reads a full row', () => {
    const r = ok(`${H}\n2024-03-15,V4,flash,4,Crimpy arete`);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { line: 2, day: '2024-03-15', gradeLabel: 'V4', gradeNumeric: 4, flash: true, stars: 4, note: 'Crimpy arete', n: 1 },
    ]);
  });
  it('a header in any order and case', () => {
    const r = ok('Grade, DATE\nV5,2024-03-15');
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!).toMatchObject({ day: '2024-03-15', gradeLabel: 'V5', flash: false, stars: null, note: null });
  });
  it('only date and grade is enough', () => {
    expect(ok('date,grade\n2024-03-15,V3').rows).toHaveLength(1);
  });
  it('strips a leading BOM; BOM+CRLF, LF and lone CR give identical rows', () => {
    const body = ['2024-03-15,V4,flash,4,Hi', '2024-03-16,V5,,,'];
    const a = ok(`﻿${H}\r\n${body.join('\r\n')}\r\n`);
    const b = ok(`${H}\n${body.join('\n')}`);
    const c = ok(`${H}\r${body.join('\r')}`);
    expect(a.rows.map((x) => ({ ...x, line: 0 }))).toEqual(b.rows.map((x) => ({ ...x, line: 0 })));
    expect(c).toEqual(b);
    expect(a).toEqual(b);
  });
  it('slash dates are normalised', () => {
    expect(ok('date,grade\n2024/03/15,V3').rows[0]!.day).toBe('2024-03-15');
  });
  it('grades: v5 becomes V5, VB is numeric 0, V0 and V17 are fine', () => {
    const rows = ok(`date,grade\n2024-03-15,v5\n2024-03-15,VB\n2024-03-15, V0 \n2024-03-15,V17`).rows;
    expect(rows.map((r) => [r.gradeLabel, r.gradeNumeric])).toEqual([['V5', 5], ['VB', 0], ['V0', 0], ['V17', 17]]);
  });
  it('result: blank and send are sends, flash is a flash, any case', () => {
    const rows = ok(`${H}\n2024-03-15,V1,,,\n2024-03-15,V2,send,,\n2024-03-15,V3,FLASH,,\n2024-03-15,V4, Send ,,`).rows;
    expect(rows.map((r) => r.flash)).toEqual([false, false, true, false]);
  });
  it('stars 1 to 5 and blank', () => {
    const rows = ok(`${H}\n2024-03-15,V1,,1,\n2024-03-15,V2,,5,\n2024-03-15,V3,,,`).rows;
    expect(rows.map((r) => r.stars)).toEqual([1, 5, null]);
  });
  it('a note of exactly NOTE_MAX is fine; a formula note is stored verbatim', () => {
    const long = 'x'.repeat(NOTE_MAX);
    expect(ok(`${H}\n2024-03-15,V1,,,${long}`).rows[0]!.note).toBe(long);
    const r = ok(`${H}\n2024-03-15,V1,,,"=HYPERLINK(""x"")"`);
    expect(r.errors).toEqual([]);
    expect(r.rows[0]!.note).toBe('=HYPERLINK("x")');
  });
  it('a quoted note with a comma and a newline', () => {
    const r = ok(`${H}\n2024-03-15,V1,,,"a, b\nc"\n2024-03-16,V2,,,`);
    expect(r.rows[0]!.note).toBe('a, b\nc');
    expect(r.rows[1]!.line).toBe(4);
  });
  it('today is accepted and 1990-01-01 is accepted', () => {
    expect(ok(`date,grade\n${TODAY},V1\n1990-01-01,V1`).errors).toEqual([]);
  });
  it('a trailing comma on a row is fine', () => {
    expect(ok(`${H}\n2024-03-15,V1,,,,`).errors).toEqual([]);
  });
});

describe('readLogbook: blanks and counting', () => {
  it('skips a blank line and a row of ,,,, without numbering them as errors', () => {
    const r = ok(`${H}\n\n2024-03-15,V1,,,\n,,,,\n   ,  ,,,\n2024-03-16,V2,,,`);
    expect(r.errors).toEqual([]);
    expect(r.rows.map((x) => x.line)).toEqual([3, 6]);
  });
  it('n counts identical rows 1, 2 and a flash on the same grade starts at 1', () => {
    const r = ok(`${H}\n2024-03-15,V3,,,\n2024-03-15,V3,send,,\n2024-03-15,V3,flash,,\n2024-03-16,V3,,,`);
    expect(r.rows.map((x) => x.n)).toEqual([1, 2, 1, 1]);
  });
  it('rowKeySource', () => {
    const r = ok(`${H}\n2024-03-15,V3,,,\n2024-03-15,V3,,,\n2024-03-15,V3,flash,,`);
    expect(r.rows.map(rowKeySource)).toEqual(['2024-03-15|V3|s|1', '2024-03-15|V3|s|2', '2024-03-15|V3|f|1']);
  });
  it('stars and note do not change the key', () => {
    const a = ok(`${H}\n2024-03-15,V3,,2,one`).rows[0]!;
    const b = ok(`${H}\n2024-03-15,V3,,5,two`).rows[0]!;
    expect(rowKeySource(a)).toBe(rowKeySource(b));
  });
  it('the template file reads as 3 rows and 0 errors', () => {
    const text = readFileSync(new URL('../../../apps/web/public/vekt-logbook-template.csv', import.meta.url), 'utf8');
    const r = ok(text);
    expect(r.errors).toEqual([]);
    expect(r.rows.map((x) => [x.day, x.gradeLabel, x.flash, x.stars, x.note])).toEqual([
      ['2024-03-15', 'V4', true, 4, 'Crimpy arete'],
      ['2024-03-15', 'V5', false, null, null],
      ['2024-03-22', 'V3', false, null, null],
    ]);
  });
});

describe('readLogbook: whole-file refusals', () => {
  it('empty and header-only files are empty', () => {
    for (const t of ['', '\n\n', '﻿', H, `${H}\n`, `${H}\n\n,,,,\n`]) {
      const r = read(t);
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error).toBe('empty');
    }
  });
  it('a wrong header is bad_header', () => {
    const r = read('day,grade\n2024-03-15,V1');
    expect(r).toMatchObject({ ok: false, error: 'bad_header', line: 1 });
  });
  it('a missing required column is bad_header', () => {
    expect(read('date,result\n2024-03-15,send')).toMatchObject({ ok: false, error: 'bad_header' });
  });
  it('an extra column is bad_header and names it', () => {
    const r = read('date,grade,gym\n2024-03-15,V1,sst');
    expect(r).toMatchObject({ ok: false, error: 'bad_header' });
    expect(!r.ok && r.message).toContain('gym');
  });
  it('a full K13 export header is bad_header', () => {
    const r = read('date,time,gym,wall,climb,grade,result,try,note,stars,grade_feel\n2024-03-15,10:00,sst,w1,c1,V4,send,1,,3,');
    expect(r).toMatchObject({ ok: false, error: 'bad_header' });
  });
  it('a duplicate column is bad_header', () => {
    expect(read('date,grade,Grade\n2024-03-15,V1,V2')).toMatchObject({ ok: false, error: 'bad_header' });
  });
  it('5,000 rows is too_many_rows', () => {
    const rows = Array.from({ length: 5000 }, () => '2024-03-15,V1,,,').join('\n');
    expect(read(`${H}\n${rows}`)).toMatchObject({ ok: false, error: 'too_many_rows' });
  });
  it('2,000 data rows is fine and 2,001 is too_many_rows', () => {
    const rows = (n: number) => Array.from({ length: n }, () => '2024-03-15,V1,,,').join('\n');
    expect(read(`${H}\n${rows(2000)}`).ok).toBe(true);
    expect(read(`${H}\n${rows(2001)}`)).toMatchObject({ ok: false, error: 'too_many_rows' });
  });
  it('rows of only commas or spaces do not count toward the row cap', () => {
    const real = (n: number) => Array.from({ length: n }, () => '2024-03-15,V1,,,');
    const out = read(`${H}\n${[...real(1500), ...Array.from({ length: 600 }, (_, i) => (i % 2 ? ',,,,' : '  ,  ,,,'))].join('\n')}`);
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.rows).toHaveLength(1500);
    expect(read(`${H}\n${real(2001).join('\n')}`)).toMatchObject({ ok: false, error: 'too_many_rows' });
  });
  it('2,001 data rows hiding behind blank lines still passes if only 2,000 are real', () => {
    const rows = Array.from({ length: 2000 }, () => '2024-03-15,V1,,,').join('\n\n');
    expect(read(`${H}\n${rows}`).ok).toBe(true);
  });
  it('an unclosed quote is a parse error with the line', () => {
    expect(read(`${H}\n2024-03-15,V1,,,ok\n2024-03-16,V2,,,"open`)).toMatchObject({ ok: false, error: 'parse', line: 3 });
  });
  it('a stray quote is a parse error with the line', () => {
    expect(read(`${H}\n2024-03-15,V1,,,ab"c`)).toMatchObject({ ok: false, error: 'parse', line: 2 });
  });
  it('a 2,001-character cell is a parse error', () => {
    expect(read(`${H}\n2024-03-15,V1,,,${'x'.repeat(2001)}`)).toMatchObject({ ok: false, error: 'parse', line: 2 });
  });
});

describe('readLogbook: row errors name line and column', () => {
  it('blank date and blank grade', () => {
    expect(oneError(',V1,,,')).toMatchObject({ line: 2, column: 'date' });
    expect(oneError('2024-03-15,,,,')).toMatchObject({ line: 2, column: 'grade' });
  });
  it('before 1990', () => {
    expect(oneError('1989-12-31,V1,,,')).toMatchObject({ line: 2, column: 'date' });
  });
  it('tomorrow on the given clock', () => {
    expect(oneError('2026-12-11,V1,,,')).toMatchObject({ line: 2, column: 'date' });
  });
  it('today at 23:30 Houston is accepted when the caller passes the gym-local day', () => {
    // 2026-12-11T05:30Z is Dec 10 23:30 in Houston; the caller converts, readLogbook only sees "2026-12-10".
    expect(readLogbook('date,grade\n2026-12-10,V1', '2026-12-10').ok).toBe(true);
  });
  it('2023-02-30 is not a day', () => {
    expect(oneError('2023-02-30,V1,,,')).toMatchObject({ line: 2, column: 'date' });
  });
  it('2024-02-29 is a day, 2023-02-29 is not', () => {
    expect(ok('date,grade\n2024-02-29,V1').errors).toEqual([]);
    expect(oneError('2023-02-29,V1,,,').column).toBe('date');
  });
  it('3/4/2024 says how to write dates', () => {
    const e = oneError('3/4/2024,V1,,,');
    expect(e).toMatchObject({ line: 2, column: 'date' });
    expect(e.message).toBe('Write dates as 2024-03-15');
  });
  it('mixed separators and junk are errors', () => {
    expect(oneError('2024-03/15,V1,,,').column).toBe('date');
    expect(oneError('yesterday,V1,,,').column).toBe('date');
  });
  it('V18, V4-6, V5+, 6A, 5.11a are grade errors', () => {
    for (const g of ['V18', 'V4-6', 'V5+', '6A', '5.11a', 'V', 'V-1', 'five']) {
      const e = oneError(`2024-03-15,${g},,,`);
      expect(e, g).toMatchObject({ line: 2, column: 'grade' });
      expect(e.message).toBe('Use V grades, V0 to V17');
    }
  });
  it('stars 0, 6, 4.5, x are errors', () => {
    for (const s of ['0', '6', '4.5', 'x', '-1']) {
      expect(oneError(`2024-03-15,V1,,${s},`), s).toMatchObject({ line: 2, column: 'stars' });
    }
  });
  it('result attempt, repeat and anything else are errors', () => {
    for (const r of ['attempt', 'repeat', 'top']) {
      const e = oneError(`2024-03-15,V1,${r},,`);
      expect(e).toMatchObject({ line: 2, column: 'result' });
      expect(e.message).toBe('Only sends can be imported: write send or flash');
    }
  });
  it('a 501-character note is an error', () => {
    expect(oneError(`2024-03-15,V1,,,${'x'.repeat(NOTE_MAX + 1)}`)).toMatchObject({ line: 2, column: 'note' });
  });
  it('extra non-blank cells beyond the header is a row error with no column', () => {
    expect(oneError('2024-03-15,V1,,,,surprise')).toMatchObject({ line: 2, column: null });
  });
  it('one row can report several columns; other rows still import', () => {
    const r = ok(`${H}\n2024-03-15,V1,,,\nbad,V99,nope,9,\n2024-03-16,V2,,,`);
    expect(r.rows.map((x) => x.line)).toEqual([2, 4]);
    expect(r.errors.map((e) => [e.line, e.column])).toEqual([[3, 'date'], [3, 'grade'], [3, 'result'], [3, 'stars']]);
  });
  it('a quoted multi-line cell reports the line where its row starts', () => {
    const r = ok(`${H}\n2024-03-15,V1,,,"a\nb"\nbad,V1,,,`);
    expect(r.errors).toEqual([{ line: 4, column: 'date', message: expect.any(String) }]);
  });
});
