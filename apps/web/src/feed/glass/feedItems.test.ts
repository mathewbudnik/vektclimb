import { HOLD_PAINT, type FeedCard, type FeedPerson, type MilestoneCard, type SessionCard, type TogetherCard } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { byDay, commentsLine, congratsLine, dayLabel, glassCards, holdHex, rowTime, sendsLine } from './feedItems';

const TZ = 'America/Chicago';
// Friday 4 Dec 2026, 14:00 in Houston.
const NOW = Date.UTC(2026, 11, 4, 20);
const H = 3_600_000;

const person = (userId: string, following: boolean): FeedPerson => ({ userId, name: userId, ink: null, grade: null, followable: true, following });
const tally = { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] };
const session = (id: string, p: FeedPerson, own = false, at = NOW): SessionCard => ({
  id,
  type: 'session',
  at,
  person: p,
  gym: 'sst',
  day: '2026-12-04',
  start: at - H,
  end: at,
  private: false,
  own,
  piecesTaken: [],
  pieceNames: [],
  sends: 3,
  hardest: 'V4',
  flashes: 0,
  grades: [],
  moreGrades: 0,
  faNames: [],
  reactions: tally,
  comments: 0,
});
const milestone = (id: string, p: FeedPerson, kind: MilestoneCard['kind']): MilestoneCard => ({ id, type: 'milestone', at: NOW, person: p, kind, value: 'V5', detail: '', congrats: 0, mine: false });
const together = (id: string, people: FeedPerson[]): TogetherCard => ({
  id,
  type: 'together',
  at: NOW,
  gym: 'sst',
  day: '2026-12-04',
  start: NOW - H,
  end: NOW,
  pieceNames: [],
  people: people.map((p) => ({ person: p, sessionId: `${p.userId}:sst:2026-12-04`, sends: 2, hardest: 'V3', piecesTaken: [], reactions: tally })),
});

describe('glassCards', () => {
  const lena = person('lena', true);
  const stranger = person('stranger', false);
  const me = person('me', false);

  it('keeps your own and followed people’s sessions, together cards and milestones', () => {
    const cards: FeedCard[] = [session('a', lena), session('b', me, true), together('t', [lena, stranger]), milestone('m', lena, 'grade'), milestone('l', me, 'level')];
    expect(glassCards(cards, 'me').map((c) => c.id)).toEqual(['a', 'b', 't', 'm', 'l']);
  });

  it('drops strangers (the gym fallback, crewmates you don’t follow) and gym news', () => {
    const cards: FeedCard[] = [
      session('s', stranger),
      together('t', [stranger, person('other', false)]),
      milestone('m', stranger, 'grade'),
      { id: 'n', type: 'night', at: NOW, gym: 'sst', day: '2026-12-04', climbers: 4, sends: 9, piecesTaken: 0, changedWallIds: [], sentence: '' },
    ];
    expect(glassCards(cards, 'me')).toEqual([]);
  });

  it('hides promotions while divisions are parked, and shows them once they are back', () => {
    const cards: FeedCard[] = [milestone('p', lena, 'promotion')];
    expect(glassCards(cards, 'me', { divisions: true })).toEqual([]);
    expect(glassCards(cards, 'me', { divisions: false }).map((c) => c.id)).toEqual(['p']);
  });
});

describe('days', () => {
  it('names the day in the gym’s timezone', () => {
    expect(dayLabel(NOW - 2 * H, NOW, TZ)).toBe('Today');
    expect(dayLabel(NOW - 24 * H, NOW, TZ)).toBe('Yesterday');
    expect(dayLabel(NOW - 3 * 24 * H, NOW, TZ)).toBe('Tuesday');
    expect(dayLabel(NOW - 10 * 24 * H, NOW, TZ)).toBe('24 Nov');
    // 03:00 UTC on 4 Dec is 21:00 on 3 Dec in Houston.
    expect(dayLabel(Date.UTC(2026, 11, 4, 3), NOW, TZ)).toBe('Yesterday');
  });

  it('groups newest-first items into one run per day', () => {
    const items = [{ at: NOW - H }, { at: NOW - 2 * H }, { at: NOW - 25 * H }, { at: NOW - 26 * H }, { at: NOW - 4 * 24 * H }];
    expect(byDay(items, NOW, TZ).map((d) => [d.label, d.items.length])).toEqual([
      ['Today', 2],
      ['Yesterday', 2],
      ['Monday', 1],
    ]);
  });

  it('times a row "2h ago" today and by the clock on an earlier day', () => {
    expect(rowTime(NOW - 2 * H, NOW, TZ)).toBe('2h ago');
    expect(rowTime(NOW - 24 * H, NOW, TZ)).toBe('2:00 PM');
  });
});

describe('words', () => {
  it('says what a session sent', () => {
    expect(sendsLine({ sends: 7, hardest: 'V5', flashes: 2 })).toBe('7 sends · hardest V5 · 2 flashes');
    expect(sendsLine({ sends: 1, hardest: 'V3', flashes: 1 })).toBe('1 send · V3 · 1 flash');
    expect(sendsLine({ sends: 0, hardest: null })).toBe('0 sends');
  });

  it('counts comments and congratulations, or says nothing', () => {
    expect(commentsLine(0)).toBeNull();
    expect(commentsLine(1)).toBe('1 comment');
    expect(commentsLine(4)).toBe('4 comments');
    expect(congratsLine(0)).toBeNull();
    expect(congratsLine(3)).toBe('3 congratulated');
  });

  it('reads a hold colour from a hex or a hold name', () => {
    expect(holdHex('#376bfb')).toBe('#376bfb');
    expect(holdHex('376BFB')).toBe('#376BFB');
    expect(holdHex('Pink')).toBe(HOLD_PAINT.pink.fill);
    expect(holdHex('Mauve')).toBeNull();
    expect(holdHex(null)).toBeNull();
  });
});
