import { describe, expect, it } from 'vitest';
import {
  SPRAY_CROWD_MIN,
  SPRAY_LIMITS,
  SprayActivityPageSchema,
  SprayCommentCreateSchema,
  SprayCommentSchema,
  SprayCommentsPageSchema,
  SprayCrowdSchema,
  SprayLogAnswerSchema,
  SprayLogCreateSchema,
  SprayLogPatchSchema,
  SprayLogSchema,
  SprayVoteSchema,
  SpraySocialSchema,
  crowdGrade,
} from './spraySocial';

const id = '0b7e5f1a-1111-4222-8333-944455556666';
const log = { id: 'l1', clientId: id, result: 'send', tries: null, day: '2026-12-01', at: 5, note: null };

describe('SprayLogCreateSchema', () => {
  it('takes a bare send', () => {
    expect(SprayLogCreateSchema.safeParse({ clientId: id, result: 'send' })).toMatchObject({ success: true });
    expect(SprayLogCreateSchema.parse({ clientId: id, result: 'attempt', tries: 99, day: '2026-02-28', note: '  beta  ' })).toEqual({
      clientId: id, result: 'attempt', tries: 99, day: '2026-02-28', note: 'beta',
    });
  });
  it('refuses bad values', () => {
    for (const bad of [
      { result: 'top' }, { tries: 0 }, { tries: 100 }, { tries: 2.5 }, { clientId: 'not-a-uuid' }, { day: '2026-02-30' }, { day: '2026-2-3' },
      { day: '2026-13-01' }, { extra: 1 }, { note: 'x'.repeat(501) }, { note: 5 },
    ]) {
      expect(SprayLogCreateSchema.safeParse({ clientId: id, result: 'send', ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
    expect(SprayLogCreateSchema.safeParse({ result: 'send' }).success).toBe(false);
    expect(SprayLogCreateSchema.safeParse({ clientId: id }).success).toBe(false);
  });
  it('allows a 500 character note', () => {
    expect(SprayLogCreateSchema.safeParse({ clientId: id, result: 'send', note: 'x'.repeat(500) }).success).toBe(true);
  });
});

describe('SprayLogPatchSchema', () => {
  it('needs at least one field; null clears tries and an empty note clears the note', () => {
    expect(SprayLogPatchSchema.safeParse({}).success).toBe(false);
    expect(SprayLogPatchSchema.safeParse({ tries: null }).success).toBe(true);
    expect(SprayLogPatchSchema.parse({ note: '' })).toEqual({ note: '' });
    expect(SprayLogPatchSchema.safeParse({ result: 'flash', day: '2026-12-01', tries: 3, note: 'x' }).success).toBe(true);
  });
  it('is strict and checks the same ranges', () => {
    for (const bad of [{ extra: 1, note: 'x' }, { tries: 0 }, { tries: 100 }, { day: '2026-02-30' }, { result: 'top' }, { note: 'x'.repeat(501) }, { clientId: id }]) {
      expect(SprayLogPatchSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('response schemas', () => {
  it('SprayLogSchema is strict', () => {
    expect(SprayLogSchema.safeParse(log).success).toBe(true);
    expect(SprayLogSchema.safeParse({ ...log, userId: 'u' }).success).toBe(false);
    expect(SprayLogSchema.safeParse({ ...log, result: 'top' }).success).toBe(false);
  });
  it('SprayLogAnswerSchema is a log with the send count, or voided', () => {
    expect(SprayLogAnswerSchema.safeParse({ log, sends: 2 }).success).toBe(true);
    expect(SprayLogAnswerSchema.safeParse({ voided: true }).success).toBe(true);
    expect(SprayLogAnswerSchema.safeParse({ voided: false }).success).toBe(false);
    expect(SprayLogAnswerSchema.safeParse({ log }).success).toBe(false);
  });
});

describe('SprayVoteSchema', () => {
  it('takes 0 to 17 and null', () => {
    for (const grade of [0, 5, 17, null]) expect(SprayVoteSchema.safeParse({ grade }).success, String(grade)).toBe(true);
    for (const grade of [18, -1, 'V5', 2.5, undefined]) expect(SprayVoteSchema.safeParse({ grade }).success, String(grade)).toBe(false);
    expect(SprayVoteSchema.safeParse({ grade: 3, extra: 1 }).success).toBe(false);
  });
});

describe('comments', () => {
  it('SprayCommentCreateSchema needs a UUID id and the comment body rules', () => {
    expect(SprayCommentCreateSchema.parse({ id, body: '  nice  ' })).toEqual({ id, body: 'nice' });
    for (const bad of [{ id: 'x', body: 'hi' }, { id, body: '' }, { id, body: '   ' }, { id, body: 'x'.repeat(501) }, { id, body: 'a‮b' }, { id, body: 'hi', extra: 1 }, { body: 'hi' }]) {
      expect(SprayCommentCreateSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it('SprayCommentSchema carries a name and an id only', () => {
    const c = { id: 'c1', author: { userId: 'u', name: 'Q' }, body: 'hi', at: 1, editedAt: null, own: false };
    expect(SprayCommentSchema.safeParse(c).success).toBe(true);
    expect(SprayCommentSchema.safeParse({ ...c, author: { userId: null, name: 'A climber' } }).success).toBe(true);
    expect(SprayCommentSchema.safeParse({ ...c, author: { ...c.author, ink: 'x' } }).success).toBe(false);
    expect(SprayCommentsPageSchema.safeParse({ items: [c], total: 1, nextCursor: null }).success).toBe(true);
    expect(SprayCommentsPageSchema.safeParse({ items: [c], total: 1 }).success).toBe(false);
  });
});

describe('crowdGrade', () => {
  it('is null below three votes', () => {
    expect(SPRAY_CROWD_MIN).toBe(3);
    expect(crowdGrade([])).toBeNull();
    expect(crowdGrade([4])).toBeNull();
    expect(crowdGrade([4, 5])).toBeNull();
  });
  it('is the lower median', () => {
    expect(crowdGrade([4, 5, 9])).toBe(5);
    expect(crowdGrade([9, 5, 4])).toBe(5);
    expect(crowdGrade([3, 4, 5, 6])).toBe(4);
    expect(crowdGrade([0, 0, 17])).toBe(0);
    expect(crowdGrade([2, 2, 2, 9, 9])).toBe(2);
  });
  it('does not change its input', () => {
    const v = [9, 4, 5];
    crowdGrade(v);
    expect(v).toEqual([9, 4, 5]);
  });
});

describe('page schemas', () => {
  it('SprayCrowdSchema', () => {
    expect(SprayCrowdSchema.safeParse({ grade: null, votes: 2, spread: null }).success).toBe(true);
    expect(SprayCrowdSchema.safeParse({ grade: 5, votes: 3, spread: [{ grade: 5, n: 3 }] }).success).toBe(true);
    expect(SprayCrowdSchema.safeParse({ grade: 5, votes: 3, spread: null, extra: 1 }).success).toBe(false);
  });
  it('SpraySocialSchema', () => {
    const s = {
      you: { logs: [log], sent: true, flashed: false, liked: false, vote: null, canVote: true },
      sends: 1, likes: 0, comments: 0,
      crowd: { grade: null, votes: 0, spread: null },
      history: [{ grade: 4, at: 1 }, { grade: null, at: 0 }],
    };
    expect(SpraySocialSchema.safeParse(s).success).toBe(true);
    expect(SpraySocialSchema.safeParse({ ...s, extra: 1 }).success).toBe(false);
    expect(SpraySocialSchema.safeParse({ ...s, you: { ...s.you, vote: 18 } }).success).toBe(false);
  });
  it('SprayActivityPageSchema', () => {
    const item = { id: 'l1', person: { userId: 'u', name: 'Q' }, result: 'flash', tries: 1, day: '2026-12-01', first: true };
    expect(SprayActivityPageSchema.safeParse({ items: [item], nextCursor: null }).success).toBe(true);
    expect(SprayActivityPageSchema.safeParse({ items: [{ ...item, result: 'attempt' }], nextCursor: null }).success).toBe(false);
    expect(SprayActivityPageSchema.safeParse({ items: [{ ...item, email: 'x' }], nextCursor: null }).success).toBe(false);
  });
});

describe('SPRAY_LIMITS', () => {
  it('are the per player hourly caps', () => {
    expect(SPRAY_LIMITS).toEqual({ log: 60, log_edit: 30, like: 120, vote: 60, comment: 20, comment_edit: 30, list: 20, list_item: 240, save: 120 });
  });
});
