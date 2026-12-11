import { describe, expect, it } from 'vitest';
import { cappedNote, downloadErrorLine, fileNameFrom } from './exportFile';

describe('fileNameFrom', () => {
  it('uses the name in Content-Disposition', () => {
    expect(fileNameFrom('attachment; filename="vekt-ascents-2026-11-26.csv"', 'vekt-ascents.csv')).toBe('vekt-ascents-2026-11-26.csv');
  });
  it('falls back when the header is missing', () => {
    expect(fileNameFrom(null, 'vekt-ascents.csv')).toBe('vekt-ascents.csv');
  });
});

describe('downloadErrorLine', () => {
  it('names the hourly limit for rate_limited', () => {
    expect(downloadErrorLine(new Error('rate_limited'))).toBe('Too many downloads this hour. Try again later.');
  });
  it.each(['401', '500', '503'])('uses the plain line for %s', (m) => {
    expect(downloadErrorLine(new Error(m))).toBe('Couldn’t download. Try again.');
  });
  it('uses the plain line for a non-error', () => {
    expect(downloadErrorLine('x')).toBe('Couldn’t download. Try again.');
  });
});

describe('cappedNote', () => {
  it('is empty when not capped', () => {
    expect(cappedNote(null)).toBe('');
  });
  it('names the cap with a thousands separator', () => {
    expect(cappedNote(50000)).toBe('Your file has your first 50,000 climbs.');
  });
});
