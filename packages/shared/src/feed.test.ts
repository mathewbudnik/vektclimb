import { describe, expect, it } from 'vitest';
import { CLIMB_COMMENTS_PAGE, ClimbCommentsPageSchema, FeedReactionBodySchema, FeedResponseSchema, parseSessionId, sessionId } from './feed';

const person = { userId: 'u1', name: 'Ada', ink: 'teal', grade: 'V4', followable: true, following: false };
const tally = { counts: { SEND: 0, BURL: 1, CLEAN: 0, RESPECT: 2 }, mine: ['BURL'] };

const cards = [
  {
    type: 'session', id: 'u1:sst:2026-12-04', at: 1, person, gym: 'sst', day: '2026-12-04', start: 1, end: 2,
    private: false, own: true, piecesTaken: ['w1'], pieceNames: ['Wall 1'], sends: 5, hardest: 'V5', flashes: 1,
    grades: [{ grade: 'V5', hold: 'red' }, { grade: 'V4', hold: null }], moreGrades: 0,
    faNames: [{ wall: 'w1', name: 'Crimp city' }], reactions: tally,
  },
  {
    type: 'together', id: 't1', at: 2, gym: 'sst', day: '2026-12-04', start: 1, end: 2,
    people: [{ person, sessionId: 'u1:sst:2026-12-04', sends: 3, hardest: 'V4', piecesTaken: [], reactions: tally }], pieceNames: [],
  },
  { type: 'raid', id: 'r1', at: 3, gym: 'sst', wallId: 'w1', pieceName: 'Wall 1', taker: person, note: 'hi', cta: null },
  { type: 'milestone', id: 'm1', at: 4, person, kind: 'grade', value: 'V5', detail: 'first V5', congrats: 2, mine: false },
  { type: 'night', id: 'n1', at: 5, gym: 'sst', day: '2026-12-04', climbers: 9, sends: 40, piecesTaken: 3, changedWallIds: ['w1'], sentence: 'Busy night' },
  { type: 'newSet', id: 's1', at: 6, gym: 'sst', wallIds: ['w1'], wallName: 'Cave', climbs: 12, low: 'V1', high: null },
  { type: 'week', id: 'wk1', at: 7, weekStart: '2026-11-30', sessions: 3, piecesHeld: 2, holdXp: 100, division: { floor: 'Terranova', result: 'up' } },
];

describe('session ids', () => {
  it('builds and round-trips', () => {
    expect(sessionId('u1', 'sst', '2026-12-04')).toBe('u1:sst:2026-12-04');
    expect(parseSessionId('u1:sst:2026-12-04')).toEqual({ userId: 'u1', gym: 'sst', day: '2026-12-04' });
  });
  it('rejects malformed ids', () => {
    expect(parseSessionId('x')).toBeNull();
    expect(parseSessionId('u1:nowhere:2026-12-04')).toBeNull();
    expect(parseSessionId('u1:sst:2026-13-45')).toBeNull();
    expect(parseSessionId('u1:sst:yesterday')).toBeNull();
  });
});

describe('FeedReactionBodySchema', () => {
  it('only lets milestones take RESPECT', () => {
    expect(FeedReactionBodySchema.safeParse({ targetType: 'milestone', targetId: 'a', kind: 'SEND' }).success).toBe(false);
    expect(FeedReactionBodySchema.safeParse({ targetType: 'milestone', targetId: 'a', kind: 'RESPECT' }).success).toBe(true);
  });
  it('caps targetId at 64', () => {
    expect(FeedReactionBodySchema.safeParse({ targetType: 'session', targetId: 'a'.repeat(65), kind: 'BURL' }).success).toBe(false);
    expect(FeedReactionBodySchema.safeParse({ targetType: 'session', targetId: 'a', kind: 'BURL' }).success).toBe(true);
  });
});

describe('FeedResponseSchema', () => {
  it('parses one card of each type', () => {
    const res = FeedResponseSchema.safeParse({ cards, nextBefore: null, caughtUp: true, suggestions: null });
    expect(res.success).toBe(true);
    expect(res.success && res.data.cards.map((c) => c.type)).toEqual(['session', 'together', 'raid', 'milestone', 'night', 'newSet', 'week']);
  });
  it('rejects an unknown card type', () => {
    expect(FeedResponseSchema.safeParse({ cards: [{ type: 'post', id: 'x', at: 1 }], nextBefore: null, caughtUp: false, suggestions: null }).success).toBe(false);
  });
});

describe('ClimbCommentsPageSchema', () => {
  const comment = { id: 'k1', author: person, body: 'Sharp crimp', at: 5, own: false };
  it('accepts a page, with and without a cursor', () => {
    expect(ClimbCommentsPageSchema.safeParse({ items: [comment], total: 25, nextCursor: '5:k1' }).success).toBe(true);
    expect(ClimbCommentsPageSchema.safeParse({ items: [], total: 0, nextCursor: null }).success).toBe(true);
  });
  it('refuses a negative or fractional total and a missing cursor key', () => {
    expect(ClimbCommentsPageSchema.safeParse({ items: [], total: -1, nextCursor: null }).success).toBe(false);
    expect(ClimbCommentsPageSchema.safeParse({ items: [], total: 1.5, nextCursor: null }).success).toBe(false);
    expect(ClimbCommentsPageSchema.safeParse({ items: [], total: 0 }).success).toBe(false);
  });
  it('pages by 20', () => expect(CLIMB_COMMENTS_PAGE).toBe(20));
});
