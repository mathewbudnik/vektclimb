import { describe, expect, it } from 'vitest';
import { SETTER_TAGS } from './setter';
import {
  FootPresetCreateSchema,
  SPRAY_BROWSE_PAGE,
  SPRAY_LIST_PARAM_MAX,
  SprayBrowseQuerySchema,
  SprayFootPresetsSchema,
  SprayProblemPageSchema,
  browseKey,
  browseParams,
  decodeCardHolds,
  decodeCursor,
  encodeCursor,
  filterHash,
  parseBrowseKey,
  asciiLower,
  type SprayBrowseQuery,
} from './sprayBrowse';

const PHOTO = 'photo-1';
const parse = (o: Record<string, string | string[]>) => SprayBrowseQuerySchema.safeParse(o);
type Q = Omit<SprayBrowseQuery, 'cursor'>;
const base: Q = { view: 'all', sort: 'new', gmin: null, gmax: null, vq: true, foot: null, tags: [], setter: null, q: null, sent: null, liked: false, hold: null, bench: false, saved: false, inList: null };
const card = {
  id: 'a', name: 'n', grade: 3, footRule: { key: 'marked', text: null }, tags: [], status: 'published', hidden: false, own: false,
  setter: { userId: 'u', name: 'U' }, publishedAt: 1, updatedAt: 2, holds: 'sA,hB', gone: 0, sends: 0, likes: 0, sent: false, liked: false, benchmark: false,
};

describe('SprayBrowseQuerySchema', () => {
  it('defaults', () => {
    expect(parse({})).toMatchObject({ success: true, data: { ...base, cursor: null } });
    expect(parse({ gmin: '2', gmax: '5' })).toMatchObject({ success: true, data: { gmin: 2, gmax: 5, vq: false } });
    expect(parse({ gmin: '2', vq: '1' })).toMatchObject({ success: true, data: { vq: true } });
    expect(parse({ mine: '1', sort: 'hard' })).toMatchObject({ success: true, data: { view: 'mine', sort: 'hard' } });
  });
  it('refuses bad values and ignores unknown keys', () => {
    for (const bad of [
      { sort: 'fresh' }, { gmin: '-1' }, { gmax: '18' }, { gmin: '3.5' }, { gmin: '6', gmax: '2' },
      { tag: [SETTER_TAGS[0]!, SETTER_TAGS[1]!, SETTER_TAGS[2]!, SETTER_TAGS[3]!] }, { tag: 'not-a-tag' },
      { q: 'x'.repeat(41) }, { q: '   ' }, { q: '' }, { q: '‮x' }, { foot: 'p:../x' }, { foot: 'custom' }, { setter: 'a b' }, { vq: 'yes' },
    ]) {
      expect(parse(bad as unknown as Record<string, string | string[]>).success, JSON.stringify(bad)).toBe(false);
    }
    expect(parse({ limit: '100', zzz: 'x' })).toMatchObject({ success: true });
    expect(parse({ q: ' Crim ' })).toMatchObject({ success: true, data: { q: 'Crim' } });
    expect(parse({ foot: 'p:abc-1' }).success).toBe(true);
    expect(parse({ tag: SETTER_TAGS[0]! }).success).toBe(true);
  });
});

describe('the hold filter', () => {
  const HOLD = '3f2b8c1e-5d4a-4b6e-9a7c-1d2e3f4a5b6c';
  it('takes one hold id, and refuses anything that is not one', () => {
    expect(parse({ hold: HOLD })).toMatchObject({ success: true, data: { hold: HOLD } });
    expect(parse({})).toMatchObject({ success: true, data: { hold: null } });
    expect(parse({ hold: 'x' }).success).toBe(false);
    expect(parse({ hold: 'x y' }).success).toBe(false);
    expect(parse({ hold: '' }).success).toBe(false);
  });
  it('lower-cases the id, so a capitalised one matches the stored id', () => {
    expect(parse({ hold: HOLD.toUpperCase() })).toMatchObject({ success: true, data: { hold: HOLD } });
  });
  it('parses the worst-case combined key (the problem page keeps its list)', () => {
    const worst: Q = {
      view: 'mine', sort: 'hard', gmin: 10, gmax: 17, vq: false, foot: `p:${'f'.repeat(36)}` as `p:${string}`, tags: [SETTER_TAGS[0]!, SETTER_TAGS[1]!, SETTER_TAGS[2]!],
      setter: 's'.repeat(64), q: '&'.repeat(40), sent: 'unsent', liked: true, hold: HOLD, bench: true, saved: true, inList: HOLD,
    };
    const key = browseKey('p'.repeat(64), worst);
    expect(key.length).toBeLessThanOrEqual(SPRAY_LIST_PARAM_MAX);
    expect(parseBrowseKey(key)).not.toBeNull();
  });
  it('binds the key, and an S5-era key without it still parses', () => {
    expect(browseKey(PHOTO, { ...base, hold: HOLD })).not.toBe(browseKey(PHOTO, base));
    expect(browseKey(PHOTO, { ...base, hold: HOLD })).toContain(`hold=${HOLD}`);
    expect(parseBrowseKey(browseKey(PHOTO, { ...base, hold: HOLD }))?.query.hold).toBe(HOLD);
    expect(parseBrowseKey('photo=photo-1&mine=0&sort=new&vq=1')).toMatchObject({ photoId: PHOTO, query: { hold: null } });
    expect(browseParams({ ...base, hold: HOLD }).get('hold')).toBe(HOLD);
    expect(browseParams(base).has('hold')).toBe(false);
  });
});

describe('the list filters', () => {
  const LIST = '7a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d';
  it('parse: bench, saved and in', () => {
    expect(parse({ bench: '1', saved: '1', in: LIST })).toMatchObject({ success: true, data: { bench: true, saved: true, inList: LIST } });
    expect(parse({})).toMatchObject({ success: true, data: { bench: false, saved: false, inList: null } });
    expect(parse({ bench: '0', saved: '0' })).toMatchObject({ success: true, data: { bench: false, saved: false } });
    expect(parse({ in: LIST.toUpperCase() })).toMatchObject({ success: true, data: { inList: LIST } });
  });
  it('refuse anything that is not a flag or a uuid', () => {
    for (const bad of [{ in: 'x' }, { in: '' }, { in: `${LIST}x` }, { bench: 'yes' }, { saved: '2' }]) expect(parse(bad as unknown as Record<string, string>).success, JSON.stringify(bad)).toBe(false);
  });
  it('each key changes browseKey, after hold, in a fixed order', () => {
    const k = browseKey(PHOTO, base);
    for (const c of [{ ...base, bench: true }, { ...base, saved: true }, { ...base, inList: LIST }]) expect(browseKey(PHOTO, c)).not.toBe(k);
    const all = browseKey(PHOTO, { ...base, hold: LIST, bench: true, saved: true, inList: LIST });
    expect(all.indexOf('hold=')).toBeLessThan(all.indexOf('bench='));
    expect(all.indexOf('bench=')).toBeLessThan(all.indexOf('saved='));
    expect(all.indexOf('saved=')).toBeLessThan(all.indexOf('in='));
    expect(browseParams(base).has('bench') || browseParams(base).has('saved') || browseParams(base).has('in')).toBe(false);
  });
  it('round-trip through parseBrowseKey, and a key without them still parses', () => {
    const q = { ...base, bench: true, saved: true, inList: LIST };
    expect(parseBrowseKey(browseKey(PHOTO, q))).toEqual({ photoId: PHOTO, query: q });
    expect(parseBrowseKey(`photo=${PHOTO}&mine=0&sort=new&vq=1&hold=${LIST}`)).toMatchObject({ query: { bench: false, saved: false, inList: null, hold: LIST } });
  });
});

describe('browseKey', () => {
  const full: Q = { view: 'mine', sort: 'hard', gmin: 2, gmax: 9, vq: false, foot: 'p:abc', tags: [SETTER_TAGS[1]!, SETTER_TAGS[0]!], setter: 'sss', q: 'a&b=c,%d#', sent: 'sent', liked: true, hold: '3f2b8c1e-5d4a-4b6e-9a7c-1d2e3f4a5b6c', bench: true, saved: true, inList: '7a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d' };
  it('is stable across tag order and differs when any field changes', () => {
    const k = browseKey(PHOTO, full);
    expect(browseKey(PHOTO, { ...full, tags: [...full.tags].reverse() })).toBe(k);
    const changed: Q[] = [
      { ...full, view: 'all' }, { ...full, sort: 'new' }, { ...full, gmin: 3 }, { ...full, gmax: 8 }, { ...full, vq: true },
      { ...full, foot: 'none' }, { ...full, tags: [SETTER_TAGS[0]!] }, { ...full, setter: 'ttt' }, { ...full, q: 'zzz' },
      { ...full, sent: 'unsent' }, { ...full, sent: null }, { ...full, liked: false }, { ...full, hold: '9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d' }, { ...full, hold: null },
      { ...full, bench: false }, { ...full, saved: false }, { ...full, inList: null }, { ...full, inList: '8a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d' },
    ];
    for (const c of changed) expect(browseKey(PHOTO, c)).not.toBe(k);
    expect(browseKey('photo-2', full)).not.toBe(k);
    expect(browseKey(PHOTO, { ...full, q: 'CRIM' })).toBe(browseKey(PHOTO, { ...full, q: 'crim' }));
  });
  it('round-trips through parseBrowseKey', () => {
    for (const q of [base, full, { ...base, gmin: 0, gmax: 17, vq: true }, { ...base, q: 'é ü' }]) {
      const got = parseBrowseKey(browseKey(PHOTO, q));
      expect(got).toEqual({ photoId: PHOTO, query: { ...q, tags: [...q.tags].sort(), q: q.q === null ? null : q.q.toLowerCase() } });
    }
  });
  it('refuses a bad key', () => {
    expect(parseBrowseKey('x'.repeat(401))).toBeNull();
    expect(parseBrowseKey(`photo=${'p'.repeat(65)}`)).toBeNull();
    expect(parseBrowseKey('photo=a%20b')).toBeNull();
    expect(parseBrowseKey('view=all')).toBeNull();
    expect(parseBrowseKey(`photo=${PHOTO}&sort=fresh`)).toBeNull();
  });
  it('browseParams carries the filter and the cursor', () => {
    const p = browseParams(full, 'CUR');
    expect(p.get('cursor')).toBe('CUR');
    expect(p.get('mine')).toBe('1');
    expect(p.getAll('tag')).toHaveLength(2);
    expect(SprayBrowseQuerySchema.parse(Object.fromEntries(p))).toMatchObject({ gmin: 2, q: 'a&b=c,%d#' });
    expect(browseParams(base).has('cursor')).toBe(false);
  });
});

describe('cursor', () => {
  const c = { v: 1 as const, s: 'easy' as const, f: filterHash('x'), k: [3, 1700000000000], id: 'abc' };
  it('round-trips', () => {
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(decodeCursor(encodeCursor({ ...c, s: 'mine', k: [5] }))).toMatchObject({ s: 'mine' });
  });
  it('refuses a malformed one', () => {
    const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(decodeCursor(enc({ ...c, extra: 1 }))).toBeNull();
    expect(decodeCursor(enc({ ...c, k: [1.5, 2] }))).toBeNull();
    expect(decodeCursor(enc({ ...c, id: 'a b' }))).toBeNull();
    expect(decodeCursor(enc({ ...c, v: 2 }))).toBeNull();
    expect(decodeCursor(enc({ ...c, k: [1] }))).toBeNull();
    expect(decodeCursor('!!!')).toBeNull();
    const good = encodeCursor(c);
    for (let i = 0; i < good.length; i++) {
      const flipped = good.slice(0, i) + (good[i] === 'A' ? 'B' : 'A') + good.slice(i + 1);
      const d = decodeCursor(flipped);
      expect(d === null || d.f !== c.f || d.id !== c.id || d.k.join() !== c.k.join() || d.s !== c.s).toBe(true);
    }
  });
  it('filterHash is 8 hex characters and stable', () => {
    expect(filterHash('abc')).toMatch(/^[0-9a-f]{8}$/);
    expect(filterHash('abc')).toBe(filterHash('abc'));
    expect(filterHash('abc')).not.toBe(filterHash('abd'));
    expect(filterHash('')).toBe('811c9dc5');
  });
});

describe('decodeCardHolds', () => {
  it('decodes what the SQL produces', () => {
    expect(decodeCardHolds('sA,hB,fC,tD')).toEqual([{ h: 'A', r: 'start' }, { h: 'B', r: 'hand' }, { h: 'C', r: 'foot' }, { h: 'D', r: 'finish' }]);
    const u = '0b7e5f1a-1111-4222-8333-944455556666';
    expect(decodeCardHolds(`s${u}`)).toEqual([{ h: u, r: 'start' }]);
  });
  it('is empty when anything is malformed', () => {
    for (const s of ['', 'xA', 's', 'sA,,hB', 'sA,hB,', 'sA hB', 'sA,h!']) expect(decodeCardHolds(s), s).toEqual([]);
  });
});

describe('page and preset schemas', () => {
  it('is strict', () => {
    expect(SprayProblemPageSchema.safeParse({ items: [card], nextCursor: null, total: 1 }).success).toBe(true);
    expect(SprayProblemPageSchema.safeParse({ items: [{ ...card, description: 'x' }], nextCursor: null, total: 1 }).success).toBe(false);
    expect(SprayProblemPageSchema.safeParse({ items: Array.from({ length: SPRAY_BROWSE_PAGE + 1 }, () => card), nextCursor: null, total: null }).success).toBe(false);
    expect(SprayProblemPageSchema.safeParse({ items: [], nextCursor: null, total: null, extra: 1 }).success).toBe(false);
    expect(SprayFootPresetsSchema.safeParse({ canEdit: true, presets: [{ id: 'a', label: 'Red feet' }] }).success).toBe(true);
    expect(SprayFootPresetsSchema.safeParse({ canEdit: true, presets: [{ id: 'a', label: 'x', extra: 1 }] }).success).toBe(false);
  });
  it('FootPresetCreateSchema', () => {
    for (const label of ['', ' ', 'x'.repeat(31), 'see www.x', '‮x']) expect(FootPresetCreateSchema.safeParse({ label }).success, label).toBe(false);
    expect(FootPresetCreateSchema.parse({ label: '  Red feet ' })).toEqual({ label: 'Red feet' });
    expect(FootPresetCreateSchema.safeParse({ label: 'a', extra: 1 }).success).toBe(false);
  });
});

describe('asciiLower', () => {
  it('folds A-Z only, as SQLite lower() does', () => {
    expect(asciiLower('Crimp É Ñandú')).toBe('crimp É Ñandú');
    expect(browseKey(PHOTO, { ...base, q: 'ÉLAN' })).toBe(browseKey(PHOTO, { ...base, q: 'ÉLAN' }));
    expect(parseBrowseKey(browseKey(PHOTO, { ...base, q: 'Élan' }))?.query.q).toBe('Élan');
  });
});

describe('S5 additions', () => {
  it('reads the activity sort, sent and liked', () => {
    expect(parse({ sort: 'activity' })).toMatchObject({ success: true, data: { sort: 'activity' } });
    expect(parse({ sent: '1' })).toMatchObject({ success: true, data: { sent: 'sent' } });
    expect(parse({ sent: '0' })).toMatchObject({ success: true, data: { sent: 'unsent' } });
    expect(parse({})).toMatchObject({ success: true, data: { sent: null, liked: false } });
    expect(parse({ liked: '1' })).toMatchObject({ success: true, data: { liked: true } });
    expect(parse({ liked: '0' })).toMatchObject({ success: true, data: { liked: false } });
    expect(parse({ sent: '2' }).success).toBe(false);
    expect(parse({ liked: 'yes' }).success).toBe(false);
  });
  it('browseKey leaves an unset sent and liked out, so an S4-era key still hashes the same', () => {
    expect(browseKey(PHOTO, base)).toBe('photo=photo-1&mine=0&sort=new&vq=1');
    const k = browseKey(PHOTO, { ...base, sent: 'sent', liked: true });
    expect(k).toContain('sent=1');
    expect(k).toContain('liked=1');
    expect(browseKey(PHOTO, { ...base, sent: 'unsent' })).toContain('sent=0');
  });
  it('parseBrowseKey round-trips sent and liked, and reads an S4-era key', () => {
    for (const q of [{ ...base, sent: 'sent' as const }, { ...base, sent: 'unsent' as const, liked: true }, { ...base, liked: true }]) {
      expect(parseBrowseKey(browseKey(PHOTO, q))).toEqual({ photoId: PHOTO, query: q });
    }
    expect(parseBrowseKey('photo=photo-1&mine=0&sort=new&vq=1')).toEqual({ photoId: PHOTO, query: base });
  });
  it('browseParams carries them', () => {
    const p = browseParams({ ...base, sent: 'unsent', liked: true });
    expect(SprayBrowseQuerySchema.parse(Object.fromEntries(p))).toMatchObject({ sent: 'unsent', liked: true });
  });
  it('the cursor takes the activity sort with one key', () => {
    const c = { v: 1 as const, s: 'activity' as const, f: filterHash('x'), k: [1700000000000], id: 'abc' };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(decodeCursor(enc({ ...c, k: [1, 2] }))).toBeNull();
  });
  it('a card needs sends, likes, sent and liked', () => {
    for (const key of ['sends', 'likes', 'sent', 'liked'] as const) {
      const { [key]: _gone, ...without } = card;
      expect(SprayProblemPageSchema.safeParse({ items: [without], nextCursor: null, total: 1 }).success, key).toBe(false);
    }
    expect(SprayProblemPageSchema.safeParse({ items: [{ ...card, sends: -1 }], nextCursor: null, total: 1 }).success).toBe(false);
  });
});
