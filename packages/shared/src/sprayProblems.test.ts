import { describe, expect, it } from 'vitest';
import { SETTER_TAGS } from './setter';
import { duplicateNumbers, SprayProblemHoldSchema,
  SPRAY_FOOT_RULES,
  SPRAY_PROBLEM_HOLDS_MAX,
  SprayProblemCreateSchema,
  SprayProblemDescSchema,
  SprayProblemNameSchema,
  SprayProblemPatchSchema,
  SprayProblemSchema,
  checkRoles,
  footRuleLabel,
  hasLink,
  randomProblemName,
  roleCounts,
  textProblem,
  type SprayRole,
} from './sprayProblems';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hold = (n: number, r: SprayRole) => ({ h: id(n), r });
const ok = [hold(1, 'start'), hold(2, 'finish')];
const body = (over: Record<string, unknown> = {}) => ({
  id: id(900),
  name: 'Test crimp line',
  grade: 3,
  footRule: { key: 'marked' },
  tags: [],
  status: 'draft',
  holds: ok,
  ...over,
});
const shape = (over: Record<string, unknown>) => SprayProblemCreateSchema.safeParse(body(over)).success;

describe('checkRoles', () => {
  it('takes 1 start and 1 finish, 2 of each, and hands and feet around them', () => {
    expect(checkRoles(ok)).toBeNull();
    expect(checkRoles([hold(1, 'start'), hold(2, 'start'), hold(3, 'hand'), hold(4, 'foot'), hold(5, 'finish'), hold(6, 'finish')])).toBeNull();
  });
  it('names the first rule that fails', () => {
    expect(checkRoles([hold(1, 'hand'), hold(2, 'finish')])).toBe('no_start');
    expect(checkRoles([hold(1, 'start'), hold(2, 'start'), hold(3, 'start'), hold(4, 'finish')])).toBe('too_many_starts');
    expect(checkRoles([hold(1, 'start'), hold(2, 'hand')])).toBe('no_finish');
    expect(checkRoles([hold(1, 'start'), hold(2, 'finish'), hold(3, 'finish'), hold(4, 'finish')])).toBe('too_many_finishes');
  });
  it('wants 2 to 60 holds in all, and no hold twice', () => {
    expect(checkRoles([hold(1, 'start')])).toBe('too_few');
    expect(checkRoles([])).toBe('too_few');
    const sixty = [hold(1, 'start'), hold(2, 'finish'), ...Array.from({ length: SPRAY_PROBLEM_HOLDS_MAX - 2 }, (_, i) => hold(10 + i, 'hand'))];
    expect(checkRoles(sixty)).toBeNull();
    expect(checkRoles([...sixty, hold(999, 'hand')])).toBe('too_many');
    expect(checkRoles([hold(1, 'start'), hold(1, 'finish')])).toBe('duplicate');
    expect(checkRoles([hold(1, 'start'), hold(2, 'finish'), hold(3, 'hand'), hold(3, 'foot')])).toBe('duplicate');
  });
  it('counts roles', () => {
    expect(roleCounts([hold(1, 'start'), hold(2, 'hand'), hold(3, 'hand'), hold(4, 'foot'), hold(5, 'finish')])).toEqual({ start: 1, hand: 2, foot: 1, finish: 1 });
  });
});

describe('create body', () => {
  it('accepts a valid body, and null or 0 for a grade', () => {
    expect(shape({})).toBe(true);
    expect(shape({ grade: null })).toBe(true);
    expect(shape({ grade: 0 })).toBe(true);
    expect(shape({ grade: 17 })).toBe(true);
  });
  it('refuses a bad grade', () => {
    for (const grade of [-1, 18, 3.5, 'V3']) expect(shape({ grade })).toBe(false);
  });
  it('refuses a role outside the four, extra keys and a non-uuid hold id', () => {
    expect(shape({ holds: [{ h: id(1), r: 'top' }, hold(2, 'finish')] })).toBe(false);
    expect(shape({ holds: [{ ...hold(1, 'start'), x: 1 }, hold(2, 'finish')] })).toBe(false);
    expect(shape({ holds: [{ h: 'nope', r: 'start' }, hold(2, 'finish')] })).toBe(false);
    expect(shape({ extra: 1 })).toBe(false);
    expect(shape({ id: 'nope' })).toBe(false);
    expect(shape({ status: 'hidden' })).toBe(false);
  });
  it('takes up to 3 distinct skill tags', () => {
    const [a, b, c, d] = SETTER_TAGS;
    expect(shape({ tags: [a, b, c] })).toBe(true);
    expect(shape({ tags: [a, b, c, d] })).toBe(false);
    expect(shape({ tags: ['crimpy'] })).toBe(false);
    expect(shape({ tags: [a, a] })).toBe(false);
  });
  it('ties the foot rule text to custom', () => {
    expect(shape({ footRule: { key: 'custom' } })).toBe(false);
    expect(shape({ footRule: { key: 'custom', text: '  ' } })).toBe(false);
    expect(shape({ footRule: { key: 'custom', text: 'Smears only' } })).toBe(true);
    expect(shape({ footRule: { key: 'custom', text: 'x'.repeat(31) } })).toBe(false);
    for (const key of Object.keys(SPRAY_FOOT_RULES)) {
      expect(shape({ footRule: { key } })).toBe(true);
      expect(shape({ footRule: { key, text: 'No' } })).toBe(false);
    }
    expect(shape({ footRule: { key: 'wide' } })).toBe(false);
  });
});

describe('text hygiene', () => {
  it('keeps a name of 1 to 40 visible characters, trimmed', () => {
    expect(SprayProblemNameSchema.parse('  Crimp line ')).toBe('Crimp line');
    for (const bad of ['', '   ', '\u200b', 'x'.repeat(41), 'a\u202eb', 'a\u0007b']) expect(SprayProblemNameSchema.safeParse(bad).success).toBe(false);
    expect(SprayProblemNameSchema.safeParse('x'.repeat(40)).success).toBe(true);
  });
  it('keeps a description of at most 500, with newlines, and empty becomes null', () => {
    expect(SprayProblemDescSchema.parse('  line one\nline two ')).toBe('line one\nline two');
    expect(SprayProblemDescSchema.parse('   ')).toBeNull();
    expect(SprayProblemDescSchema.parse('')).toBeNull();
    expect(SprayProblemDescSchema.safeParse('x'.repeat(501)).success).toBe(false);
    expect(SprayProblemDescSchema.safeParse('x'.repeat(500)).success).toBe(true);
    expect(SprayProblemDescSchema.safeParse('a\u202eb').success).toBe(false);
    expect(SprayProblemDescSchema.safeParse('\u200b').success).toBe(false);
  });
  it('sees a link by its scheme or www', () => {
    for (const t of ['see https://x.io', 'WWW.spam', 'ftp://a', 'x://y']) expect(hasLink(t)).toBe(true);
    for (const t of ['V4.no', 'example.com', 'crimp line', 'a:b']) expect(hasLink(t)).toBe(false);
  });
});

describe('text rules', () => {
  const bad = (schema: { safeParse: (v: unknown) => { success: boolean } }, t: unknown) => expect(schema.safeParse(t).success, JSON.stringify(t)).toBe(false);
  const good = (schema: { safeParse: (v: unknown) => { success: boolean } }, t: unknown) => expect(schema.safeParse(t).success, JSON.stringify(t)).toBe(true);
  it('refuses bidi controls, other control characters and line separators in every text field', () => {
    for (const ch of ['\u202e', '\u202a', '\u2066', '\u2069', '\u200e', '\u200f', '\u061c', '\u0000', '\u001b', '\u0007', '\t', '\r', '\u2028', '\u2029']) {
      bad(SprayProblemNameSchema, `a${ch}b`);
      bad(SprayProblemDescSchema, `a${ch}b`);
      bad(SprayProblemCreateSchema, body({ footRule: { key: 'custom', text: `a${ch}b` } }));
    }
    bad(SprayProblemNameSchema, 'a\nb');
    good(SprayProblemDescSchema, 'a\nb');
  });
  it('keeps text that needs joiners: Persian, emoji sequences, subdivision flags, soft hyphens', () => {
    for (const t of ['می\u200cروم', '🏳️\u200d🌈', '👨\u200d👩\u200d👧', '🏴\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}', 'cru\u00adx', '🔥', '🔥🔥']) {
      good(SprayProblemNameSchema, t);
      good(SprayProblemDescSchema, t);
      good(SprayProblemCreateSchema, body({ footRule: { key: 'custom', text: t } }));
    }
  });
  it('wants something visible, and caps combining marks', () => {
    for (const t of ['!!!', '...', '\u200b', '\u200d\u200d']) {
      bad(SprayProblemNameSchema, t);
      bad(SprayProblemDescSchema, t);
    }
    good(SprayProblemNameSchema, 'V4!');
    bad(SprayProblemNameSchema, 'a\u0301\u0302\u0303\u0304');
    bad(SprayProblemDescSchema, 'a\u0301\u0302\u0303\u0304');
    good(SprayProblemNameSchema, 'a\u0301\u0302\u0303');
  });
  it('counts code points, not UTF-16 units', () => {
    good(SprayProblemNameSchema, '𝐚'.repeat(40));
    bad(SprayProblemNameSchema, '𝐚'.repeat(41));
    good(SprayProblemCreateSchema, body({ footRule: { key: 'custom', text: '𝐚'.repeat(30) } }));
    bad(SprayProblemCreateSchema, body({ footRule: { key: 'custom', text: '𝐚'.repeat(31) } }));
    good(SprayProblemDescSchema, '𝐚'.repeat(500));
    bad(SprayProblemDescSchema, '𝐚'.repeat(501));
  });
  it('sees a link through width, joiners and combining marks, but not "Awww."', () => {
    for (const t of ['ｈｔｔｐｓ：／／x.io', 'w\u034Fww.spam', 'ｗｗｗ．ｘ．ｃｏｍ', 'https:\u200b//evil.com', 'w\u200cww.x', 'see www.x.io', 'ftp:\u2060//a']) expect(hasLink(t), t).toBe(true);
    for (const t of ['Awww. so close', 'V4.no', 'awww.', 'a:b']) expect(hasLink(t), t).toBe(false);
  });
  it('a comment holds at most 10 line breaks and never 3 in a row; a description is unchanged', () => {
    expect(textProblem('comment', Array(11).fill('a').join('\n'))).toBeNull();
    expect(textProblem('comment', Array(12).fill('a').join('\n'))).toBe('control');
    expect(textProblem('comment', 'a\n\nb')).toBeNull();
    expect(textProblem('comment', 'a\n\n\nb')).toBe('control');
    expect(textProblem('comment', 'a\n \n\t\nb')).toBe('control');
    expect(textProblem('comment', 'a\n'.repeat(250))).toBe('control');
    expect(textProblem('description', Array(12).fill('a').join('\n'))).toBeNull();
  });
  it('textProblem names the rule that failed, and agrees with the schemas', () => {
    expect(textProblem('name', 'Crimp line')).toBeNull();
    expect(textProblem('name', '   ')).toBe('empty');
    expect(textProblem('name', 'x'.repeat(41))).toBe('too_long');
    expect(textProblem('name', 'a\u202eb')).toBe('bidi');
    expect(textProblem('name', 'a\u0000b')).toBe('control');
    expect(textProblem('name', 'a\nb')).toBe('control');
    expect(textProblem('description', 'a\nb')).toBeNull();
    expect(textProblem('description', '!!!')).toBe('unreadable');
    expect(textProblem('name', 'a\u0301\u0302\u0303\u0304')).toBe('marks');
    expect(textProblem('footRule', 'x'.repeat(31))).toBe('too_long');
    expect(textProblem('name', 'see https://x.io')).toBe('link');
    expect(textProblem('description', '')).toBeNull();
    for (const t of ['ok', '', '!!!', 'a\u202eb', '🔥']) expect(textProblem('description', t) === null, t).toBe(SprayProblemDescSchema.safeParse(t).success && !hasLink(t));
  });
});

describe('patch body', () => {
  it('needs a baseVersion and at least one change', () => {
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0 }).success).toBe(false);
    expect(SprayProblemPatchSchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, name: 'A' }).success).toBe(true);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, grade: null }).success).toBe(true);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, status: 'published' }).success).toBe(true);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, holds: ok }).success).toBe(true);
  });
  it('refuses an id, an unknown key and a bad status', () => {
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, id: id(1), name: 'A' }).success).toBe(false);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, name: 'A', x: 1 }).success).toBe(false);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, status: 'hidden' }).success).toBe(false);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: -1, name: 'A' }).success).toBe(false);
  });
});

describe('photo id', () => {
  it('is optional on create and patch, and not a change by itself', () => {
    expect(shape({ photoId: 'p1' })).toBe(true);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, photoId: 'p1' }).success).toBe(false);
    expect(SprayProblemPatchSchema.safeParse({ baseVersion: 0, photoId: 'p1', name: 'A' }).success).toBe(true);
  });
});

describe('labels and names', () => {
  it('labels a foot rule', () => {
    expect(footRuleLabel('marked', null)).toBe('Marked feet only');
    expect(footRuleLabel('none', null)).toBe('No feet');
    expect(footRuleLabel('custom', 'Smears only')).toBe('Smears only');
  });
  it('makes a name of two words, at most 40 characters, for every pair', () => {
    const seen = new Set<string>();
    for (let a = 0; a < 40; a++) {
      for (let n = 0; n < 40; n++) {
        const seq = [(a + 0.5) / 40, (n + 0.5) / 40];
        let i = 0;
        const name = randomProblemName(() => seq[i++ % 2]!);
        expect(name).toMatch(/^\S+ \S+$/);
        expect(name.length).toBeLessThanOrEqual(40);
        expect(SprayProblemNameSchema.safeParse(name).success).toBe(true);
        seen.add(name);
      }
    }
    expect(seen.size).toBe(1600);
  });
  it('stays inside the lists for rand() = 0 and the largest value below 1', () => {
    expect(randomProblemName(() => 0)).toMatch(/^\S+ \S+$/);
    expect(randomProblemName(() => 0.9999999999)).toMatch(/^\S+ \S+$/);
  });
});

describe('read shapes', () => {
  const problem = {
    id: id(1), version: 0, name: 'A', grade: null, footRule: { key: 'marked', text: null }, description: null, tags: [], status: 'published',
    createdAt: 1, updatedAt: 1, publishedAt: 1,
    wall: { id: 'w', name: 'Wall', angleDeg: 40 }, gym: { slug: 'sst', name: 'SST' },
    photo: { id: 'p', width: 10, height: 10, version: 1, current: true, replacedAt: null },
    setter: null, own: false, canEdit: false, canEditHolds: false, canHide: false, canDelete: false, hidden: false, benchmark: false,
    holds: [{ id: id(2), role: 'start', points: [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2]], removed: false }],
  };
  it('parses a problem and a list', () => {
    expect(SprayProblemSchema.safeParse(problem).success).toBe(true);
    expect(SprayProblemSchema.safeParse({ ...problem, ink: 'x' }).success).toBe(false);
    const { benchmark: _b, ...noBench } = problem;
    expect(SprayProblemSchema.safeParse(noBench).success).toBe(false);
    expect(SprayProblemSchema.safeParse({ ...problem, benchmark: true }).success).toBe(true);
    const { canDelete: _c, ...noDelete } = problem;
    expect(SprayProblemSchema.safeParse(noDelete).success).toBe(false);
    const { replacedAt: _r, ...p0 } = problem.photo;
    expect(SprayProblemSchema.safeParse({ ...problem, photo: p0 }).success).toBe(false);
    expect(SprayProblemSchema.safeParse({ ...problem, photo: { ...problem.photo, current: false, replacedAt: 5 } }).success).toBe(true);
  });
});

describe('hold numbers', () => {
  it('takes an optional n of 1 to 60 and finds one used twice', () => {
    const h = '00000000-0000-4000-8000-000000000001';
    for (const n of [undefined, 1, 60]) expect(SprayProblemHoldSchema.safeParse({ h, r: 'hand', n }).success).toBe(true);
    for (const n of [0, 61, 1.5, '1', null]) expect(SprayProblemHoldSchema.safeParse({ h, r: 'hand', n }).success).toBe(false);
    expect(duplicateNumbers([{ n: 1 }, {}, {}, { n: 2 }])).toBe(false);
    expect(duplicateNumbers([{ n: 2 }, {}, { n: 2 }])).toBe(true);
  });
});
