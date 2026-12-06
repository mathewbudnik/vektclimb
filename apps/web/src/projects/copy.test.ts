import { describe, expect, it } from 'vitest';
import { rowMeta, sentOnTryText, tickTries, triesText } from './copy';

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
  describe('tickTries', () => {
    const send = (clientId: string, o: { tries?: number; flash?: boolean; project?: boolean } = {}) => ({ clientId, grade: 'V4', flash: false, ...o });
    it('the server value wins', () => {
      expect(tickTries([send('a', { tries: 2, project: true })], [{ clientId: 'a', sentOnTry: 6 }])).toEqual([
        { clientId: 'a', grade: 'V4', text: 'Sent on the 6th try', project: true },
      ]);
      // The server knows the count is unknown: no local guess.
      expect(tickTries([send('a', { tries: 2 })], [{ clientId: 'a', sentOnTry: null }])).toEqual([]);
      // A local flash the server counted otherwise follows the server.
      expect(tickTries([send('a', { flash: true })], [{ clientId: 'a', sentOnTry: 6 }])).toEqual([
        { clientId: 'a', grade: 'V4', text: 'Sent on the 6th try', project: false },
      ]);
      expect(tickTries([send('a', { flash: true })], [{ clientId: 'a', sentOnTry: null }])).toEqual([]);
      expect(tickTries([send('a', { tries: 3 })], [{ clientId: 'a', sentOnTry: 1 }])).toEqual([
        { clientId: 'a', grade: 'V4', text: 'Flash · first try', project: false },
      ]);
    });
    it('falls back to the local count', () => {
      expect(tickTries([send('a', { tries: 4 })])).toEqual([{ clientId: 'a', grade: 'V4', text: 'Sent on the 5th try', project: false }]);
      expect(tickTries([send('a', { flash: true })], [{ clientId: 'a' }])).toEqual([{ clientId: 'a', grade: 'V4', text: 'Flash · first try', project: false }]);
    });
    it('drops sends whose try is unknown', () => {
      expect(tickTries([send('a'), send('b', { tries: 0, project: true })])).toEqual([]);
    });
  });
});
