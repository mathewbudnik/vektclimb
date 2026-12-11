import { describe, expect, it } from 'vitest';
import {
  SPRAY_BENCHMARKS_NAME,
  SPRAY_CIRCUIT_COLORS,
  SPRAY_GYM_LISTS_MAX,
  SPRAY_LISTS_MAX,
  SPRAY_LIST_BODY_MAX,
  SPRAY_LIST_DESCRIPTION_MAX,
  SPRAY_LIST_ITEMS_MAX,
  SPRAY_LIST_KINDS,
  SPRAY_LIST_NAME_MAX,
  SprayBenchmarkAnswerSchema,
  SprayGymListOrderSchema,
  SprayListAddSchema,
  SprayListCreateSchema,
  SprayListOrderSchema,
  SprayListPageSchema,
  SprayListPatchSchema,
  SprayListSummarySchema,
  SprayProblemListsSchema,
  SpraySaveAnswerSchema,
  SprayWallListsSchema,
} from './sprayLists';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const create = (o: Record<string, unknown>) => SprayListCreateSchema.safeParse(o);

describe('constants', () => {
  it('are the plan numbers', () => {
    expect([SPRAY_LISTS_MAX, SPRAY_GYM_LISTS_MAX, SPRAY_LIST_ITEMS_MAX, SPRAY_LIST_NAME_MAX, SPRAY_LIST_DESCRIPTION_MAX, SPRAY_LIST_BODY_MAX]).toEqual([50, 20, 200, 40, 200, 16384]);
    expect(SPRAY_LIST_KINDS).toEqual(['personal', 'official', 'circuit', 'benchmarks']);
    expect(SPRAY_CIRCUIT_COLORS).toEqual(['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'black', 'white']);
    expect(SPRAY_BENCHMARKS_NAME).toBe('Benchmarks');
  });
});

describe('SprayListCreateSchema', () => {
  it('takes a personal list and defaults to private with no description or colour', () => {
    expect(create({ id: id(1), kind: 'personal', name: 'Warm-ups' })).toMatchObject({
      success: true,
      data: { id: id(1), kind: 'personal', name: 'Warm-ups', public: false, description: null, color: null },
    });
    expect(create({ id: id(1), kind: 'personal', name: ' Warm-ups ', public: true })).toMatchObject({ success: true, data: { name: 'Warm-ups', public: true } });
  });
  it('lower-cases the id', () => {
    const up = '3F2B8C1E-5D4A-4B6E-9A7C-1D2E3F4A5B6C';
    expect(create({ id: up, kind: 'personal', name: 'x' })).toMatchObject({ success: true, data: { id: up.toLowerCase() } });
  });
  it('refuses a 41 character name, an empty one, and zero-width or bidi characters', () => {
    expect(create({ id: id(1), kind: 'personal', name: 'x'.repeat(40) }).success).toBe(true);
    expect(create({ id: id(1), kind: 'personal', name: 'x'.repeat(41) }).success).toBe(false);
    expect(create({ id: id(1), kind: 'personal', name: '   ' }).success).toBe(false);
    expect(create({ id: id(1), kind: 'personal', name: 'a​b' }).success).toBe(false);
    expect(create({ id: id(1), kind: 'personal', name: 'a‮b' }).success).toBe(false);
    expect(create({ id: id(1), kind: 'personal', name: 'a\nb' }).success).toBe(false);
  });
  it('needs a colour for a circuit and nowhere else', () => {
    expect(create({ id: id(1), kind: 'circuit', name: 'Endurance 1' }).success).toBe(false);
    expect(create({ id: id(1), kind: 'circuit', name: 'Endurance 1', color: 'teal' }).success).toBe(false);
    expect(create({ id: id(1), kind: 'circuit', name: 'Endurance 1', color: 'blue' })).toMatchObject({ success: true, data: { color: 'blue' } });
    expect(create({ id: id(1), kind: 'official', name: 'Warm-ups', color: 'blue' }).success).toBe(false);
    expect(create({ id: id(1), kind: 'personal', name: 'Mine', color: 'blue' }).success).toBe(false);
    for (const c of SPRAY_CIRCUIT_COLORS) expect(create({ id: id(1), kind: 'circuit', name: 'c', color: c }).success).toBe(true);
  });
  it('allows a description on gym kinds only, up to 200 characters', () => {
    expect(create({ id: id(1), kind: 'official', name: 'Warm-ups', description: 'Easy ones first.' })).toMatchObject({ success: true, data: { description: 'Easy ones first.' } });
    expect(create({ id: id(1), kind: 'official', name: 'Warm-ups', description: 'x'.repeat(200) }).success).toBe(true);
    expect(create({ id: id(1), kind: 'official', name: 'Warm-ups', description: 'x'.repeat(201) }).success).toBe(false);
    expect(create({ id: id(1), kind: 'personal', name: 'Mine', description: 'hello' }).success).toBe(false);
    expect(create({ id: id(1), kind: 'personal', name: 'Mine', description: null }).success).toBe(true);
  });
  it('allows public on a personal list only', () => {
    expect(create({ id: id(1), kind: 'official', name: 'Warm-ups', public: true }).success).toBe(false);
    expect(create({ id: id(1), kind: 'circuit', name: 'c', color: 'red', public: true }).success).toBe(false);
    expect(create({ id: id(1), kind: 'official', name: 'Warm-ups', public: false }).success).toBe(true);
  });
  it('never makes a benchmarks list, and refuses an extra key or a bad id', () => {
    expect(create({ id: id(1), kind: 'benchmarks', name: 'Benchmarks' }).success).toBe(false);
    expect(create({ id: id(1), kind: 'personal', name: 'x', extra: 1 }).success).toBe(false);
    expect(create({ id: 'not-a-uuid', kind: 'personal', name: 'x' }).success).toBe(false);
    expect(create({ kind: 'personal', name: 'x' }).success).toBe(false);
  });
});

describe('SprayListPatchSchema', () => {
  const patch = (o: Record<string, unknown>) => SprayListPatchSchema.safeParse(o);
  it('needs at least one key', () => {
    expect(patch({}).success).toBe(false);
    expect(patch({ name: 'New' }).success).toBe(true);
    expect(patch({ public: true }).success).toBe(true);
    expect(patch({ description: null }).success).toBe(true);
    expect(patch({ color: 'pink' }).success).toBe(true);
  });
  it('checks each key by the create rules, and refuses extra keys', () => {
    expect(patch({ name: 'x'.repeat(41) }).success).toBe(false);
    expect(patch({ name: 'a​b' }).success).toBe(false);
    expect(patch({ description: 'x'.repeat(201) }).success).toBe(false);
    expect(patch({ color: 'teal' }).success).toBe(false);
    expect(patch({ kind: 'official' }).success).toBe(false);
    expect(patch({ color: null }).success).toBe(false);
  });
});

describe('order bodies', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => id(i + 1));
  it('takes 1 to 200 unique ids, lower-cased', () => {
    expect(SprayListOrderSchema.safeParse({ problems: ids(1) }).success).toBe(true);
    expect(SprayListOrderSchema.safeParse({ problems: ids(200) }).success).toBe(true);
    expect(SprayListOrderSchema.safeParse({ problems: [] }).success).toBe(false);
    expect(SprayListOrderSchema.safeParse({ problems: ids(201) }).success).toBe(false);
    expect(SprayListOrderSchema.safeParse({ problems: [id(1), id(1)] }).success).toBe(false);
    expect(SprayListOrderSchema.safeParse({ problems: ['x'] }).success).toBe(false);
    expect(SprayListOrderSchema.safeParse({ problems: ids(2), extra: 1 }).success).toBe(false);
    const up = '3F2B8C1E-5D4A-4B6E-9A7C-1D2E3F4A5B6C';
    expect(SprayListOrderSchema.parse({ problems: [up] }).problems).toEqual([up.toLowerCase()]);
    expect(SprayListOrderSchema.safeParse({ problems: [up, up.toLowerCase()] }).success).toBe(false);
  });
  it('a full order fits the body cap', () => {
    expect(JSON.stringify({ problems: ids(200) }).length).toBeLessThan(SPRAY_LIST_BODY_MAX);
  });
  it('gym lists take 1 to 20', () => {
    expect(SprayGymListOrderSchema.safeParse({ lists: ids(20) }).success).toBe(true);
    expect(SprayGymListOrderSchema.safeParse({ lists: ids(21) }).success).toBe(false);
    expect(SprayGymListOrderSchema.safeParse({ lists: [] }).success).toBe(false);
    expect(SprayGymListOrderSchema.safeParse({ lists: [id(1), id(1)] }).success).toBe(false);
  });
});

describe('answer shapes', () => {
  const summary = { id: id(1), kind: 'circuit', name: 'Endurance 1', color: 'blue', public: false, count: 12, sent: 4, pastCount: 0, updatedAt: 5 };
  const item = { id: id(2), name: 'A', grade: 4, footRule: { key: 'marked', text: null }, sent: false, benchmark: true, current: true, hidden: false, addedAt: 1 };
  const page = {
    id: id(1), kind: 'circuit', name: 'Endurance 1', description: null, color: 'blue', public: false, own: false, canEdit: false, owner: null,
    wall: { id: 'w', name: 'Steep', angleDeg: 40 }, items: [item], count: 1, sent: 0, updatedAt: 5,
  };
  it('parse and stay strict', () => {
    expect(SprayListSummarySchema.safeParse(summary).success).toBe(true);
    expect(SprayListSummarySchema.safeParse({ ...summary, createdByStaff: 's1' }).success).toBe(false);
    expect(SprayListSummarySchema.safeParse({ ...summary, color: 'teal' }).success).toBe(false);
    const lists = { canEdit: true, gym: [summary], saved: { count: 3, sent: 1, onPhoto: 2 }, mine: [] };
    expect(SprayWallListsSchema.safeParse(lists).success).toBe(true);
    expect(SprayWallListsSchema.safeParse({ ...lists, extra: 1 }).success).toBe(false);
    expect(SprayListPageSchema.safeParse(page).success).toBe(true);
    expect(SprayListPageSchema.safeParse({ ...page, id: null, kind: 'saved' }).success).toBe(true);
    expect(SprayListPageSchema.safeParse({ ...page, owner: { id: null, name: 'A climber' } }).success).toBe(true);
    expect(SprayListPageSchema.safeParse({ ...page, items: Array.from({ length: 201 }, () => item) }).success).toBe(false);
    expect(SprayListPageSchema.safeParse({ ...page, kind: 'crew' }).success).toBe(false);
    expect(SprayListPageSchema.safeParse({ ...page, items: [{ ...item, email: 'x' }] }).success).toBe(false);
    expect(SprayListAddSchema.safeParse({ added: true, count: 3 }).success).toBe(true);
    expect(SprayBenchmarkAnswerSchema.safeParse({ benchmark: true }).success).toBe(true);
    expect(SpraySaveAnswerSchema.safeParse({ saved: true, count: 4 }).success).toBe(false);
    expect(SpraySaveAnswerSchema.safeParse({ saved: false }).success).toBe(true);
    expect(SprayProblemListsSchema.safeParse({ saved: false, benchmark: false, canBenchmark: true, lists: [{ id: id(1), kind: 'personal', name: 'x', has: true }] }).success).toBe(true);
  });
});
