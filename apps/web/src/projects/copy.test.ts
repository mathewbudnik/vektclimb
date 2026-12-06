import { describe, expect, it } from 'vitest';
import { rowMeta, sentOnTryText, triesText } from './copy';

describe('projects copy', () => {
  it('triesText', () => {
    expect(triesText(0)).toBe('Not tried');
    expect(triesText(1)).toBe('1 try');
    expect(triesText(5)).toBe('5 tries');
  });
  it('sentOnTryText', () => {
    expect(sentOnTryText(1, true)).toBe('Flash · first try');
    expect(sentOnTryText(null, true)).toBe('Flash · first try');
    expect(sentOnTryText(6, false)).toBe('Sent on the 6th try');
    expect(sentOnTryText(2, false)).toBe('Sent on the 2nd try');
    expect(sentOnTryText(null, false)).toBeNull();
    expect(sentOnTryText(1, false)).toBeNull();
  });
  it('rowMeta', () => {
    expect(rowMeta({ tries: 5, project: true })).toBe('Project · 5 tries');
    expect(rowMeta({ tries: 1, project: true })).toBe('Project · 1 try');
    expect(rowMeta({ tries: 5, project: false })).toBe('5 tries');
    expect(rowMeta({ tries: 0, project: true })).toBe('Project');
    expect(rowMeta({ tries: 0, project: false })).toBeNull();
    expect(rowMeta()).toBeNull();
  });
});
