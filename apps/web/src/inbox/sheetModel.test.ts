import { describe, expect, it } from 'vitest';
import { INBOX_ICON, rowAction, splitNew, threadOf } from './sheetModel';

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

  it('the first unread items (counted at open) are the new ones', () => {
    expect(splitNew(['a', 'b', 'c'], 2)).toEqual({ fresh: ['a', 'b'], earlier: ['c'] });
    expect(splitNew(['a'], 5)).toEqual({ fresh: ['a'], earlier: [] });
    expect(splitNew(['a', 'b'], 0)).toEqual({ fresh: [], earlier: ['a', 'b'] });
  });

  it('every kind has a Remix icon', () => {
    for (const kind of ['wall_taken', 'new_set', 'league_week', 'crew_send', 'bounty_paid', 'bounties_up', 'comment', 'reply', 'respect', 'follow', 'friend_grade'] as const)
      expect(INBOX_ICON[kind]).toBeTruthy();
  });
});
