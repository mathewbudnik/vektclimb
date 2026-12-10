import { describe, expect, it } from 'vitest';
import { NoteBodySchema } from './tags';

describe('NoteBodySchema', () => {
  it('trims, allows empty (clears), and caps at 500', () => {
    expect(NoteBodySchema.parse({ note: '  hi  ' })).toEqual({ note: 'hi' });
    expect(NoteBodySchema.parse({ note: '' })).toEqual({ note: '' });
    expect(NoteBodySchema.safeParse({ note: 'x'.repeat(500) }).success).toBe(true);
    expect(NoteBodySchema.safeParse({ note: 'x'.repeat(501) }).success).toBe(false);
    expect(NoteBodySchema.safeParse({}).success).toBe(false);
  });
});
