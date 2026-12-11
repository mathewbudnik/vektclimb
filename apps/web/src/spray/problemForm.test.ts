import { SprayProblemCreateSchema, randomProblemName, type SprayProblem } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { form, formCreate, formDirty, formIssue, formPatch, initForm, issueLine, presetOf } from './problemForm';

const H = '00000000-0000-4000-8000-000000000001';
const U = '00000000-0000-4000-8000-0000000000aa';
const holds = [{ h: H, r: 'start' as const }, { h: '00000000-0000-4000-8000-000000000002', r: 'finish' as const }];
const stored = (over: Partial<SprayProblem> = {}): SprayProblem => ({
  id: U, version: 2, name: 'Quiet Otter', grade: 3, footRule: { key: 'marked', text: null }, description: null, tags: ['holds-crimp'], status: 'draft',
  createdAt: 1, updatedAt: 1, publishedAt: null,
  wall: { id: 'w', name: '30° wall', angleDeg: 30 }, gym: { slug: 'sst', name: 'SST' }, photo: { id: 'p', width: 2048, height: 1536, version: 1, current: true, replacedAt: null },
  setter: null, own: true, canEdit: true, canEditHolds: true, canHide: false, canDelete: false, hidden: false, benchmark: false, holds: [], ...over,
});

describe('initForm', () => {
  it('starts with V?, marked feet and nothing else', () => {
    expect(initForm(null)).toEqual({ name: '', grade: null, footKey: 'marked', footText: '', tags: [], description: '' });
  });
  it('loads a problem, with its custom foot words', () => {
    const f = initForm(stored({ footRule: { key: 'custom', text: 'No heel hooks' }, description: 'Hello', grade: 0 }));
    expect(f).toMatchObject({ name: 'Quiet Otter', grade: 0, footKey: 'custom', footText: 'No heel hooks', description: 'Hello', tags: ['holds-crimp'] });
  });
});

describe('form reducer', () => {
  it('Random fills the name from the injected rand', () => {
    const f = form(initForm(null), { type: 'random', rand: () => 0 });
    expect(f.name).toBe(randomProblemName(() => 0));
    expect(f.name).toBe('Quiet Otter');
  });
  it('sets each field', () => {
    let f = initForm(null);
    f = form(f, { type: 'name', value: 'Mine' });
    f = form(f, { type: 'grade', value: 4 });
    f = form(f, { type: 'footKey', value: 'custom' });
    f = form(f, { type: 'footText', value: 'Own words' });
    f = form(f, { type: 'description', value: 'Text' });
    expect(f).toMatchObject({ name: 'Mine', grade: 4, footKey: 'custom', footText: 'Own words', description: 'Text' });
  });
  it('allows 3 styles and ignores a 4th, and a toggle removes', () => {
    let f = initForm(null);
    for (const t of ['holds-crimp', 'holds-jug', 'movement-dyno', 'terrain-slab']) f = form(f, { type: 'tag', value: t });
    expect(f.tags).toEqual(['holds-crimp', 'holds-jug', 'movement-dyno']);
    expect(form(f, { type: 'tag', value: 'holds-jug' }).tags).toEqual(['holds-crimp', 'movement-dyno']);
  });
});

describe('formIssue and formCreate', () => {
  const ok = { ...initForm(null), name: 'Mine' };
  it('names the first thing to fix, and what is wrong with it', () => {
    expect(formIssue(initForm(null))).toBe('name_empty');
    expect(formIssue({ ...ok, name: '   ' })).toBe('name_empty');
    expect(formIssue({ ...ok, name: 'x'.repeat(41) })).toBe('name_long');
    expect(formIssue({ ...ok, name: '\u200B\u200B' })).toBe('name_chars');
    expect(formIssue({ ...ok, name: 'a\u202Eb' })).toBe('name_chars');
    expect(formIssue({ ...ok, description: 'x'.repeat(501) })).toBe('description_long');
    expect(formIssue({ ...ok, description: 'a\u202Eb' })).toBe('description_chars');
    expect(formIssue({ ...ok, name: 'Zero\u200Dwidth joiner' })).toBeNull();
    expect(formIssue({ ...ok, footKey: 'custom', footText: '' })).toBe('foot_empty');
    expect(formIssue({ ...ok, footKey: 'custom', footText: 'x'.repeat(31) })).toBe('foot_long');
    expect(formIssue({ ...ok, footKey: 'custom', footText: 'a\u0007b' })).toBe('foot_chars');
    expect(formIssue({ ...ok, name: 'see https://x.io' })).toBe('link');
    expect(formIssue({ ...ok, description: 'WWW.spam' })).toBe('link');
    expect(formIssue({ ...ok, footKey: 'custom', footText: 'ftp://a' })).toBe('link');
    expect(formIssue(ok)).toBeNull();
  });
  it('words each issue as the fix to make', () => {
    const lines = (['name_empty', 'name_long', 'name_chars', 'description_long', 'description_chars', 'foot_empty', 'foot_long', 'foot_chars', 'link'] as const).map(issueLine);
    expect(new Set(lines).size).toBe(9);
    expect(issueLine('name_long')).toContain('40 characters');
    expect(issueLine('name_chars')).toContain('hidden characters');
    expect(issueLine('name_empty')).not.toContain('hidden');
    expect(issueLine('link')).toBe("Links aren't allowed in problems.");
  });
  it('makes a body the worker accepts', () => {
    const body = formCreate({ ...ok, tags: ['holds-crimp'], description: '  hi  ' }, U, 'published', holds);
    expect(SprayProblemCreateSchema.safeParse(body).success).toBe(true);
    expect(body).toMatchObject({ id: U, name: 'Mine', grade: null, footRule: { key: 'marked' }, description: 'hi', status: 'published', holds });
    expect((body.footRule as { text?: string }).text).toBeUndefined();
    expect(formCreate({ ...ok, footKey: 'custom', footText: ' Own ' }, U, 'draft', holds).footRule).toEqual({ key: 'custom', text: 'Own' });
  });
});

describe('formPatch', () => {
  const p = stored();
  const same = initForm(p);
  it('is empty when nothing changed', () => {
    expect(formPatch(same, p)).toEqual({});
    expect(formDirty(same, p)).toBe(false);
  });
  it('has only what changed', () => {
    expect(formPatch({ ...same, name: 'New' }, p)).toEqual({ name: 'New' });
    expect(formPatch({ ...same, grade: null }, p)).toEqual({ grade: null });
    expect(formPatch({ ...same, tags: [] }, p)).toEqual({ tags: [] });
    expect(formPatch({ ...same, description: 'Hi' }, p)).toEqual({ description: 'Hi' });
    expect(formPatch({ ...same, footKey: 'custom', footText: 'x' }, p)).toEqual({ footRule: { key: 'custom', text: 'x' } });
    expect(formDirty({ ...same, name: 'New' }, p)).toBe(true);
  });
  it('a blank description over none is no change; clearing one sends null', () => {
    expect(formPatch({ ...same, description: '   ' }, p)).toEqual({});
    expect(formPatch({ ...same, description: '' }, stored({ description: 'Old' }))).toEqual({ description: null });
  });
});

describe('gym foot-rule presets', () => {
  const presets = [{ id: 'a', label: 'Red feet' }, { id: 'b', label: 'No heel hooks' }];
  it('choosing one sets custom with the preset text, which is what is sent', () => {
    const f = form(initForm(null), { type: 'preset', label: 'Red feet' });
    expect(f).toMatchObject({ footKey: 'custom', footText: 'Red feet' });
    expect(formIssue({ ...f, name: 'Quiet Otter' })).toBeNull();
    expect(formCreate({ ...f, name: 'Quiet Otter' }, U, 'draft', holds).footRule).toEqual({ key: 'custom', text: 'Red feet' });
  });
  it('finds the preset a form matches, ignoring case and spaces', () => {
    expect(presetOf({ ...initForm(null), footKey: 'custom', footText: ' red FEET ' }, presets)).toEqual(presets[0]);
    expect(presetOf({ ...initForm(null), footKey: 'custom', footText: 'Own words' }, presets)).toBeNull();
    expect(presetOf({ ...initForm(null), footKey: 'marked', footText: 'Red feet' }, presets)).toBeNull();
    expect(presetOf({ ...initForm(null), footKey: 'custom', footText: 'Red feet' }, [])).toBeNull();
  });
});
