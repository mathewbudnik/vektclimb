import { describe, expect, it, vi } from 'vitest';
import { forgetEverywhere } from '../src/names';
import type { Env } from '../src/index';

describe('forgetEverywhere', () => {
  it('one failing room does not stop the others', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const called: string[] = [];
    const env = {
      DB: { prepare: () => ({ all: async () => ({ results: [{ id: 'g1', slug: 'a' }, { id: 'g2', slug: 'b' }, { id: 'g3', slug: 'c' }] }) }) },
      GYM_ROOM: {
        idFromName: (s: string) => s,
        get: (s: string) => ({
          forgetNames: async () => {
            called.push(s);
            if (s === 'a') throw new Error('boom');
          },
        }),
      },
    } as unknown as Env;
    await expect(forgetEverywhere(env, ['u1'])).resolves.toBeUndefined();
    expect(called).toEqual(['a', 'b', 'c']);
  });
});
