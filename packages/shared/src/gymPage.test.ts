import { describe, expect, it } from 'vitest';
import { RATING_MIN_VOTES } from './api';
import { CLASSIC_MIN_RATERS, GYM_POST_MAX, GymFollowSchema, GymPageSchema, GymPostBodySchema } from './gymPage';

const ok = (body: string) => GymPostBodySchema.safeParse({ body });

describe('GymPostBodySchema', () => {
  it('takes plain text, trims it, and keeps newlines and the emoji joiner', () => {
    expect(GymPostBodySchema.parse({ body: '  Hours:\nMon 6-10\nTue 6-10  ' }).body).toBe('Hours:\nMon 6-10\nTue 6-10');
    expect(ok('Send it 🧗‍♀️').success).toBe(true);
    expect(ok('x'.repeat(GYM_POST_MAX)).success).toBe(true);
    expect(ok('🧗').success).toBe(true);
    expect(ok('Открыто 6-10').success).toBe(true);
    expect(ok('!!!').success).toBe(true);
    expect(ok('\u3164 ok').success).toBe(true);
    expect(ok('🧗').success).toBe(true);
    expect(ok('Открыто 6-10').success).toBe(true);
    expect(ok('!!!').success).toBe(true);
    expect(ok('\u3164 ok').success).toBe(true);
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
    ['only a Hangul filler', '\u3164\u115F\u1160\uFFA0'],
    ['only a braille blank', '\u2800'],
    ['only a combining grapheme joiner', '\u034F'],
    ['only a variation selector', '\uFE0F'],
    ['only blanks that look empty', ' \u3164\u2800\u034F\uFE0F\n'],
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
    expect(parsed).toEqual({ gym: { slug: 'sst', name: 'SST' }, canPost: false, news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [], following: false, home: false, hours: null });
  });

  it('reads opening hours, with a missing day closed', () => {
    const base = { gym: { slug: 'sst', name: 'SST' }, canPost: false, news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [] };
    const hours = { timezone: 'America/Chicago', days: { mon: ['06:00', '23:00'], sun: ['08:00', '20:00'] } };
    expect(GymPageSchema.parse({ ...base, hours }).hours).toEqual(hours);
    expect(() => GymPageSchema.parse({ ...base, hours: { timezone: 'America/Chicago', days: { mon: ['6am', '11pm'] } } })).toThrow();
  });

  it('reads following and home when sent', () => {
    const body = { gym: { slug: 'sst', name: 'SST' }, canPost: false, news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [], following: true, home: true };
    expect(GymPageSchema.parse(body)).toMatchObject({ following: true, home: true });
  });
});

describe('GymFollowSchema', () => {
  it('is { following }', () => {
    expect(GymFollowSchema.parse({ following: true, x: 1 })).toEqual({ following: true });
    expect(GymFollowSchema.safeParse({}).success).toBe(false);
  });
});

it('CLASSIC_MIN_RATERS is the rating crowd minimum', () => {
  expect(CLASSIC_MIN_RATERS).toBe(RATING_MIN_VOTES);
});
