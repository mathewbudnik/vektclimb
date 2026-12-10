import { describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('./tagQueue', () => ({ tagQueue: { discardOthers: async (u: string) => void calls.push(`tag:${u}`), flush: vi.fn() } }));
vi.mock('./noteQueue', () => ({ noteQueue: { discardOthers: async (u: string) => void calls.push(`note:${u}`), flush: vi.fn() } }));
vi.mock('./rateQueue', () => ({ rateQueue: { discardOthers: async (u: string) => void calls.push(`rate:${u}`), flush: vi.fn() } }));
vi.mock('./tryQueue', () => ({ tryQueue: { discardOthers: async (u: string) => void calls.push(`try:${u}`) } }));

const { discardHeldFor } = await import('./useLogQueue');

describe('Discard others', () => {
  it('clears other players\' sends, tags, notes, ratings and tries', async () => {
    const queue = { discardOthers: async (u: string) => void calls.push(`log:${u}`) };
    await discardHeldFor('u1', queue as never);
    expect(calls).toEqual(['log:u1', 'tag:u1', 'note:u1', 'rate:u1', 'try:u1']);
  });
});
