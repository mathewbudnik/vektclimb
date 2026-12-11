// K24: the strict RFC 4180 parser behind the logbook import.
import { describe, expect, it } from 'vitest';
import { parseCsv } from './csvParse';

const opts = { maxRows: 100, maxCell: 2000 };
const cells = (text: string) => {
  const r = parseCsv(text, opts);
  if (!r.ok) throw new Error(`parse failed: ${r.error} at ${r.line}`);
  return r.rows.map((x) => x.cells);
};
const fail = (text: string, o = opts) => {
  const r = parseCsv(text, o);
  if (r.ok) throw new Error('expected a parse error');
  return r;
};

describe('parseCsv', () => {
  it('splits plain rows and cells', () => {
    expect(cells('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });
  it('keeps empty cells: a,,c is three cells', () => {
    expect(cells('a,,c')).toEqual([['a', '', 'c']]);
  });
  it('CRLF, LF and a lone CR give the same rows', () => {
    const want = [['a', 'b'], ['1', '2'], ['3', '4']];
    expect(cells('a,b\r\n1,2\r\n3,4')).toEqual(want);
    expect(cells('a,b\n1,2\n3,4')).toEqual(want);
    expect(cells('a,b\r1,2\r3,4')).toEqual(want);
  });
  it('a trailing newline does not add a row', () => {
    expect(cells('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(cells('a,b\n1,2\n')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('a quoted cell holds a comma', () => {
    expect(cells('"a, b",c')).toEqual([['a, b', 'c']]);
  });
  it('a quoted cell holds a newline and a doubled quote', () => {
    expect(cells('x,"line one\nline ""two"""\ny,z')).toEqual([['x', 'line one\nline "two"'], ['y', 'z']]);
  });
  it('a quoted empty cell is an empty cell', () => {
    expect(cells('a,"",c')).toEqual([['a', '', 'c']]);
  });
  it('reports the physical line where each record starts', () => {
    const r = parseCsv('h\n"a\nb",1\n\nlast', opts);
    expect(r.ok && r.rows.map((x) => x.line)).toEqual([1, 2, 4, 5]);
  });
  it('a CRLF inside a quoted cell counts as one line', () => {
    const r = parseCsv('"a\r\nb",1\r\nz', opts);
    expect(r.ok && r.rows.map((x) => x.line)).toEqual([1, 3]);
  });
  it('an unclosed quote is an error at the record start', () => {
    expect(fail('a,b\n1,"never closed\nmore')).toEqual({ ok: false, error: 'unclosed_quote', line: 2 });
  });
  it('a quote inside an unquoted cell is a stray quote', () => {
    expect(fail('a,b\nab"c,d')).toEqual({ ok: false, error: 'stray_quote', line: 2 });
  });
  it('text after a closing quote is a stray quote', () => {
    expect(fail('"ab"c,d')).toEqual({ ok: false, error: 'stray_quote', line: 1 });
  });
  it('a space before an opening quote is a stray quote', () => {
    expect(fail('a, "b"')).toEqual({ ok: false, error: 'stray_quote', line: 1 });
  });
  it('stops early at maxRows', () => {
    const text = Array.from({ length: 5000 }, (_, i) => `r${i}`).join('\n');
    expect(fail(text, { maxRows: 10, maxCell: 2000 })).toEqual({ ok: false, error: 'too_many_rows', line: 11 });
  });
  it('exactly maxRows rows is fine', () => {
    expect(cells('a\nb\nc')).toHaveLength(3);
    expect(parseCsv('a\nb\nc', { maxRows: 3, maxCell: 10 }).ok).toBe(true);
  });
  it('blank lines do not count toward maxRows', () => {
    const r = parseCsv('a\n\n\n\nb', { maxRows: 2, maxCell: 10 });
    expect(r.ok).toBe(true);
  });
  it('a 2,000-character cell passes and a 2,001-character cell fails', () => {
    expect(parseCsv(`a,${'x'.repeat(2000)}`, opts).ok).toBe(true);
    expect(fail(`h\na,${'x'.repeat(2001)}`)).toEqual({ ok: false, error: 'cell_too_long', line: 2 });
    expect(fail(`"${'x'.repeat(2001)}"`).error).toBe('cell_too_long');
  });
  it('an empty string has no rows', () => {
    expect(cells('')).toEqual([]);
  });
});
