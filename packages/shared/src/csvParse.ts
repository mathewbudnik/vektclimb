// K24: a strict RFC 4180 CSV parser for the logbook import. The caller strips the BOM and decodes the bytes.
// A quoted cell may hold commas, newlines and "". A quote inside an unquoted cell, text after a closing quote
// and an unclosed quote are errors. CRLF, LF and a lone CR all end a record.

export type CsvRow = { line: number; cells: string[] };
export type CsvError = 'unclosed_quote' | 'stray_quote' | 'cell_too_long' | 'too_many_rows';
export type CsvResult = { ok: true; rows: CsvRow[] } | { ok: false; error: CsvError; line: number };

type State = 'start' | 'plain' | 'quoted' | 'closed';

/**
 * `line` is the 1-based physical line where each record starts. A line with nothing on it is returned as `['']`
 * and and a record whose cells are all blank do not count toward `maxRows`. Parsing stops at the first record past `maxRows`, so a huge file costs little.
 */
export const parseCsv = (text: string, opts: { maxRows: number; maxCell: number }): CsvResult => {
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cur = '';
  let state: State = 'start';
  let touched = false; // any character consumed in the current record
  let line = 1;
  let recLine = 1;
  let counted = 0;

  const fail = (error: CsvError, at = recLine): CsvResult => ({ ok: false, error, line: at });
  const endRecord = (): CsvResult | null => {
    cells.push(cur);
    if (cells.some((c) => c.trim() !== '')) {
      counted += 1;
      if (counted > opts.maxRows) return fail('too_many_rows');
    }
    rows.push({ line: recLine, cells });
    cells = [];
    cur = '';
    state = 'start';
    touched = false;
    return null;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const eol = ch === '\n' || ch === '\r';
    if (eol && state !== 'quoted') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      const err = endRecord();
      if (err) return err;
      line += 1;
      recLine = line;
      continue;
    }
    if (!touched) touched = true;
    if (state === 'quoted') {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else state = 'closed';
      } else if (eol) {
        if (ch === '\r' && text[i + 1] === '\n') i += 1;
        cur += '\n';
        line += 1;
      } else cur += ch;
    } else if (state === 'closed') {
      if (ch === ',') {
        cells.push(cur);
        cur = '';
        state = 'start';
      } else return fail('stray_quote');
    } else if (ch === ',') {
      cells.push(cur);
      cur = '';
      state = 'start';
    } else if (ch === '"') {
      if (state === 'plain') return fail('stray_quote');
      state = 'quoted';
    } else {
      cur += ch;
      state = 'plain';
    }
    if (cur.length > opts.maxCell) return fail('cell_too_long');
  }
  if (state === 'quoted') return fail('unclosed_quote');
  if (touched || cells.length > 0) {
    const err = endRecord();
    if (err) return err;
  }
  return { ok: true, rows };
};
