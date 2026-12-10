import { describe, expect, it } from 'vitest';
import { RATING_MIN_VOTES } from './api';
import { CLASSIC_MIN_RATERS, GYM_POST_MAX, GymPageSchema, GymPostBodySchema } from './gymPage';

const ok = (body: string) => GymPostBodySchema.safeParse({ body });

describe('GymPostBodySchema', () => {
  it('takes plain text, trims it, and keeps newlines and the emoji joiner', () => {
    expect(GymPostBodySchema.parse({ body: '  Hours:\nMon 6-10\nTue 6-10  ' }).body).toBe('Hours:\nMon 6-10\nTue 6-10');
    expect(ok('Send it 🧗‍♀️').success).toBe(true);
    expect(ok('x'.repeat(GYM_POST_MAX)).success).toBe(true);
  });

  it.each([
    ['only invisible characters', '​‌⁠'],
    ['a bidi override', 'Hello‮'],
    ['a bidi isolate', '⁦x'],
    ['a zero-width space inside text', 'a​b'],
    ['a tab inside text', 'a\tb'],
    ['a carriage return', 'a\r\nb'],
    ['only spaces and newlines', '  \n \n  '],
    ['more than 500 characters', 'x'.repeat(GYM_POST_MAX + 1)],
    ['nothing', ''],
    ['only a joiner', '‍'],
  ])('refuses %s', (_name, body) => {
    expect(ok(body).success).toBe(false);
  });

  it('counts the limit after trimming', () => {
    expect(ok(` ${'x'.repeat(GYM_POST_MAX)} `).success).toBe(true);
  });
});

describe('GymPageSchema', () => {
  it('strips an unknown key instead of rejecting it', () => {
    const body = { gym: { slug: 'sst', name: 'SST', extra: 1 }, canPost: false, news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [], more: true };
    const parsed = GymPageSchema.parse(body);
    expect(parsed).toEqual({ gym: { slug: 'sst', name: 'SST' }, canPost: false, news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [] });
  });
});

it('CLASSIC_MIN_RATERS is the rating crowd minimum', () => {
  expect(CLASSIC_MIN_RATERS).toBe(RATING_MIN_VOTES);
});
