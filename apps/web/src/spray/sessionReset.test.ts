import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

const dropAll = vi.fn();
const forget = vi.fn();
vi.mock('./usePhotoUrl', () => ({ dropAllPhotoUrls: dropAll }));
vi.mock('./browseSession', () => ({ forgetVisits: forget }));
const { clearSpraySession } = await import('./sessionReset');

describe('clearSpraySession', () => {
  it('forgets lists, photos and every cached spray query, and nothing else', () => {
    const qc = new QueryClient();
    qc.setQueryData(['spray', 'browse', 'p', 'k'], 1);
    qc.setQueryData(['me', 'sst'], 2);
    clearSpraySession(qc);
    expect(dropAll).toHaveBeenCalled();
    expect(forget).toHaveBeenCalled();
    expect(qc.getQueryData(['spray', 'browse', 'p', 'k'])).toBeUndefined();
    expect(qc.getQueryData(['me', 'sst'])).toBe(2);
  });
});
