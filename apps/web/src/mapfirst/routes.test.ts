import { describe, expect, it } from 'vitest';
import { detentOffset } from '../design/sheetDetents';
import { dragCloses, historyIndex, sheetKey, sheetOf, stepsToMap } from './routes';

describe('sheetOf: the sheet a path opens over the map', () => {
  it('every registry path', () => {
    expect(sheetOf('/you')).toEqual({ kind: 'you' });
    expect(sheetOf('/profile')).toEqual({ kind: 'profile' });
    expect(sheetOf('/climber/u7')).toEqual({ kind: 'profile', userId: 'u7' });
    expect(sheetOf('/feed')).toEqual({ kind: 'feed' });
    expect(sheetOf('/projects')).toEqual({ kind: 'projects' });
    expect(sheetOf('/lists')).toEqual({ kind: 'projects' });
    expect(sheetOf('/lists/l1')).toEqual({ kind: 'projects', list: 'l1' });
    expect(sheetOf('/inbox')).toEqual({ kind: 'inbox' });
    expect(sheetOf('/settings')).toEqual({ kind: 'settings' });
    expect(sheetOf('/settings/delete')).toEqual({ kind: 'settings' });
    expect(sheetOf('/climb/c-12')).toEqual({ kind: 'climb', climbId: 'c-12' });
    expect(sheetOf('/session/u1%3Asst%3A2026-12-10')).toEqual({ kind: 'session', sessionId: 'u1:sst:2026-12-10' });
    expect(sheetOf('/gym/memorial')).toEqual({ kind: 'gym', slug: 'memorial' });
  });

  it('a trailing slash is the same path', () => {
    expect(sheetOf('/feed/')).toEqual({ kind: 'feed' });
    expect(sheetOf('/climb/c-12/')).toEqual({ kind: 'climb', climbId: 'c-12' });
    expect(sheetOf('/settings/delete/')).toEqual({ kind: 'settings' });
  });

  it('the bare map and every page that is not a sheet: none', () => {
    for (const p of ['/', '', '/constructor', '/__proto__', '/stack', '/crew', '/lists/l1/x', '/settings/x', '/settings/delete/x', '/spray/w1', '/spray/w1/holds', '/climb', '/gym', '/tv/sst', '/setter/sst', '/onboarding', '/lab/halftone-map'])
      expect(sheetOf(p), p).toBeNull();
  });

  it('an id that is not valid percent-encoding is kept as it came', () => {
    expect(sheetOf('/climb/50%')).toEqual({ kind: 'climb', climbId: '50%' });
  });
});

describe('sheetKey', () => {
  it('one key per sheet, and per thing in it', () => {
    expect(sheetKey({ kind: 'feed' })).toBe('feed');
    expect(sheetKey({ kind: 'profile' })).toBe('profile');
    expect(sheetKey({ kind: 'profile', userId: 'u7' })).toBe('profile:u7');
    expect(sheetKey({ kind: 'projects', list: 'l1' })).not.toBe(sheetKey({ kind: 'projects' }));
    expect(sheetKey({ kind: 'climb', climbId: 'a' })).not.toBe(sheetKey({ kind: 'climb', climbId: 'b' }));
  });
  it('Settings and its Delete account page are one sheet, so going between them does not slide a new sheet in', () => {
    expect(sheetKey(sheetOf('/settings/delete')!)).toBe(sheetKey(sheetOf('/settings')!));
  });
});

describe('closing goes back to the map entry', () => {
  it('reads the router index from the history state', () => {
    expect(historyIndex({ __TSR_index: 4, key: 'k' })).toBe(4);
    expect(historyIndex(null)).toBeNull();
    expect(historyIndex({})).toBeNull();
  });

  it('steps back to the map when it is behind; otherwise none (the sheet entry becomes the map)', () => {
    expect(stepsToMap(6, 5)).toBe(1); // map, then a sheet (You swapped for Feed is still one entry)
    expect(stepsToMap(7, 5)).toBe(2); // map, sheet, a sheet opened from it
    expect(stepsToMap(5, 5)).toBeNull();
    expect(stepsToMap(3, 5)).toBeNull();
    expect(stepsToMap(4, null)).toBeNull(); // a reload at a sheet: where the map was is not known
    expect(stepsToMap(null, 2)).toBeNull();
  });
});

describe('dragCloses: a drag down past the smallest height closes the sheet', () => {
  const vh = 844;
  const small = 0.26 * vh;
  it('a short drag or a slow one back to the smallest height does not', () => {
    expect(dragCloses('small', 20, 0, vh)).toBe(false);
    expect(dragCloses('half', detentOffset('small', vh) - detentOffset('half', vh), 0, vh)).toBe(false);
  });
  it('dragged well below the smallest height does', () => {
    expect(dragCloses('small', small * 0.5, 0, vh)).toBe(true);
    expect(dragCloses('half', detentOffset('small', vh) - detentOffset('half', vh) + small * 0.5, 0, vh)).toBe(true);
  });
  it('a fling down from the smallest height does; a fling up never does', () => {
    expect(dragCloses('small', 30, 1.2, vh)).toBe(true);
    expect(dragCloses('small', -30, -1.2, vh)).toBe(false);
    expect(dragCloses('full', -200, -2, vh)).toBe(false);
  });
});
