import { describe, expect, it } from 'vitest';
import { ListPageSchema, ListPatchSchema, NewListSchema } from './lists';

describe('lists schemas', () => {
  it('NewListSchema defaults public to false and trims the name', () => {
    expect(NewListSchema.parse({ name: '  Project day  ' })).toEqual({ name: 'Project day', public: false });
  });

  it('refuses an empty, blank or 41-character name', () => {
    expect(NewListSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(NewListSchema.safeParse({ name: 'x'.repeat(41) }).success).toBe(false);
    expect(NewListSchema.safeParse({ name: 'x'.repeat(40) }).success).toBe(true);
  });

  it('ListPatchSchema refuses {} and takes either key', () => {
    expect(ListPatchSchema.safeParse({}).success).toBe(false);
    expect(ListPatchSchema.safeParse({ public: true }).success).toBe(true);
    expect(ListPatchSchema.safeParse({ name: 'A' }).success).toBe(true);
  });

  it('ListPageSchema strips an unknown key instead of rejecting it', () => {
    const page = { id: 'l', name: 'n', public: true, own: false, owner: { id: null, name: 'A climber' }, items: [], updatedAt: 1, future: 1 };
    const out = ListPageSchema.parse(page);
    expect(out).not.toHaveProperty('future');
  });
});
