import { afterEach, describe, expect, it, vi } from 'vitest';
import { postClimbComment } from './useClimbComments';

afterEach(() => vi.unstubAllGlobals());

const stored = { id: 'c1', author: { userId: 'u1', name: 'Ann', ink: 'teal', grade: 'V6', followable: false, following: false }, body: 'Crimpy', at: 1, own: true };

describe('postClimbComment', () => {
  it('sends a client id with the text, the same one again on a retry after a lost answer, and takes the 200 replay as posted', async () => {
    const f = vi.fn<typeof fetch>(async () => {
      throw new TypeError('offline');
    });
    vi.stubGlobal('fetch', f);
    await expect(postClimbComment('k1', 'Crimpy')).rejects.toThrow('offline');
    f.mockImplementation(async () => new Response(JSON.stringify(stored), { status: 200 }));
    expect((await postClimbComment('k1', 'Crimpy')).id).toBe('c1');
    const sent = f.mock.calls.map((c) => JSON.parse(c[1]!.body as string) as { id: string; body: string });
    expect(sent[0]).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/), body: 'Crimpy' });
    expect(sent[1]!.id).toBe(sent[0]!.id);
  });
});
