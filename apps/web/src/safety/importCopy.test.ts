import { describe, expect, it } from 'vitest';
import { importClimbLine, importDayLine, importErrorLine, importRowLabel, importRowProblem, previewLine } from './importCopy';

const coded = (code: string, body?: unknown) => new Error(code, { cause: body });

describe('importErrorLine', () => {
  it.each([
    ['too_large', 'That file is over 256 KB.'],
    ['too_many_rows', 'That file has more than 2,000 climbs. Split it into smaller files.'],
    ['not_text', 'That isn’t a CSV text file. Save it as CSV (UTF-8).'],
    ['empty', 'That file has no climbs in it.'],
    ['rate_limited', 'Too many imports this hour. Try again later.'],
    ['suspended', 'Imports are off while your account is suspended.'],
    ['500', 'Couldn’t import. Try again.'],
  ])('%s', (code, line) => {
    expect(importErrorLine(coded(code))).toBe(line);
  });
  it('uses the server message for bad_header', () => {
    expect(importErrorLine(coded('bad_header', { message: 'Column gym isn’t in the template' }))).toBe('Column gym isn’t in the template');
  });
  it('falls back for bad_header without a message', () => {
    expect(importErrorLine(coded('bad_header'))).toBe('That file doesn’t match the template.');
  });
  it('is plain for a non-error', () => {
    expect(importErrorLine('x')).toBe('Couldn’t import. Try again.');
  });
});

describe('previewLine', () => {
  it('lists the three counts', () => {
    expect(previewLine({ toAdd: 212, alreadyImported: 3, errorCount: 2 })).toBe('212 climbs to add · 3 already imported · 2 rows with problems');
  });
  it('leaves out zero counts and uses singulars', () => {
    expect(previewLine({ toAdd: 1, alreadyImported: 0, errorCount: 1 })).toBe('1 climb to add · 1 row with a problem');
    expect(previewLine({ toAdd: 0, alreadyImported: 5, errorCount: 0 })).toBe('0 climbs to add · 5 already imported');
  });
  it('groups thousands', () => {
    expect(previewLine({ toAdd: 1500, alreadyImported: 0, errorCount: 0 })).toBe('1,500 climbs to add');
  });
});

describe('importRowProblem', () => {
  it('names the line', () => {
    expect(importRowProblem({ line: 14, message: 'Use V grades, V0 to V17' })).toBe('Line 14: Use V grades, V0 to V17');
  });
});

describe('importRowLabel', () => {
  it('reads date and count', () => {
    expect(importRowLabel(new Date(2026, 11, 12, 12).getTime(), 212)).toBe('12 Dec 2026 · 212 climbs');
    expect(importRowLabel(new Date(2026, 0, 3, 12).getTime(), 1)).toBe('3 Jan 2026 · 1 climb');
  });
});

describe('importDayLine', () => {
  it('counts climbs, flashes and the hardest', () => {
    expect(importDayLine({ sends: 5, flashes: 2, hardest: 'V5' })).toBe('5 climbs, 2 flashes, hardest V5');
    expect(importDayLine({ sends: 1, flashes: 1, hardest: 'V3' })).toBe('1 climb, 1 flash, hardest V3');
    expect(importDayLine({ sends: 2, flashes: 0, hardest: null })).toBe('2 climbs, 0 flashes');
  });
});

describe('importClimbLine', () => {
  it('joins grade, flash, stars and note', () => {
    expect(importClimbLine({ grade: 'V5', flash: true, stars: 4, note: '=1+1' })).toBe('V5 · Flash · ★4 · =1+1');
    expect(importClimbLine({ grade: 'V3', flash: false, stars: null, note: null })).toBe('V3');
  });
});
