import { describe, expect, it, vi } from 'vitest';
import { rowAction, splitNew, threadOf } from './sheetModel';

// Crews, divisions and the feed are paused in a normal build (parked.ts); these tests are about them being on.
vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');

describe('inbox sheet rows', () => {
  it('a comment on a session opens its thread inside the sheet, with the id decoded', () => {
    expect(threadOf({ kind: 'comment', href: '/session/u1%3Asst%3A2026-12-14' })).toEqual({ type: 'session', id: 'u1:sst:2026-12-14' });
    expect(rowAction({ kind: 'reply', href: '/session/u1%3Asst%3A2026-12-14' })).toEqual({ kind: 'thread', target: { type: 'session', id: 'u1:sst:2026-12-14' } });
  });

  it('a reply on a climb opens the climb thread', () => {
    expect(threadOf({ kind: 'reply', href: '/climb/c-arch-1' })).toEqual({ type: 'climb', id: 'c-arch-1' });
  });

  it('only comments and replies open a thread; a broken escape keeps the raw id', () => {
    expect(threadOf({ kind: 'respect', href: '/session/u1%3Asst%3A2026-12-14' })).toBeNull();
    expect(threadOf({ kind: 'comment', href: undefined })).toBeNull();
    expect(threadOf({ kind: 'comment', href: '/session/%E0%A4%A' })).toEqual({ type: 'session', id: '%E0%A4%A' });
  });

  it('anything else with a link goes there; no link, or the league while divisions are parked, does nothing', () => {
    expect(rowAction({ kind: 'wall_taken', href: '/?gym=sst' })).toEqual({ kind: 'link', href: '/?gym=sst' });
    expect(rowAction({ kind: 'crew_send', href: undefined })).toEqual({ kind: 'none' });
    expect(rowAction({ kind: 'league_week', href: '/stack?gym=sst' }, { divisions: true })).toEqual({ kind: 'none' });
    expect(rowAction({ kind: 'league_week', href: '/stack?gym=sst' }, { divisions: false })).toEqual({ kind: 'link', href: '/stack?gym=sst' });
  });

  it('an item about a wall or a climb opens it over the map: the map at ?wall=, the climb sheet at /climb/', () => {
    // The worker's hrefs (push/compose.ts urlOf): one wall taken or one new set names the wall; a climb's comment its climb.
    expect(rowAction({ kind: 'wall_taken', href: '/?gym=sst&wall=w%201' })).toEqual({ kind: 'link', href: '/?gym=sst&wall=w%201' });
    expect(rowAction({ kind: 'new_set', href: '/?gym=sst&wall=w1' })).toEqual({ kind: 'link', href: '/?gym=sst&wall=w1' });
    expect(rowAction({ kind: 'comment', href: '/climb/c1' })).toEqual({ kind: 'thread', target: { type: 'climb', id: 'c1' } });
    expect(rowAction({ kind: 'friend_grade', href: '/climb/c1' })).toEqual({ kind: 'link', href: '/climb/c1' });
  });

  it('the first unread items (counted at open) are the new ones', () => {
    expect(splitNew(['a', 'b', 'c'], 2)).toEqual({ fresh: ['a', 'b'], earlier: ['c'] });
    expect(splitNew(['a'], 5)).toEqual({ fresh: ['a'], earlier: [] });
    expect(splitNew(['a', 'b'], 0)).toEqual({ fresh: [], earlier: ['a', 'b'] });
  });
});

describe('inbox rows while the feed, crews and divisions are paused', () => {
  const paused = { divisions: true, feed: true };
  it('a link to the feed, a crew or the divisions page does nothing', () => {
    for (const href of ['/feed', '/feed?view=crew', '/crew', '/stack']) expect(rowAction({ kind: 'respect', href }, paused)).toEqual({ kind: 'none' });
  });
  it('they link again once the switch is on, and other links are untouched', () => {
    expect(rowAction({ kind: 'respect', href: '/feed' }, { divisions: false, feed: false })).toEqual({ kind: 'link', href: '/feed' });
    expect(rowAction({ kind: 'new_set', href: '/gym/sst' }, paused)).toEqual({ kind: 'link', href: '/gym/sst' });
  });
});
