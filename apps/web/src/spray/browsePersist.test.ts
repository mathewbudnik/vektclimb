import { beforeEach, describe, expect, it, vi } from 'vitest';

const write = vi.fn();
vi.mock('./browseFilter', async (orig) => ({ ...(await orig<typeof import('./browseFilter')>()), writeBrowse: (...a: unknown[]) => write(...a) }));
const { persistVisit, startVisitFor, forgetVisits } = await import('./browseSession');
const { DEFAULT_BROWSE } = await import('./browseFilter');

beforeEach(() => {
  write.mockClear();
  forgetVisits();
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ liked: true }), setItem: () => {}, removeItem: () => {}, key: () => null, length: 0 });
});

describe('persistVisit', () => {
  it('keeps the visit and the remembered filters when asked to remember', () => {
    persistVisit(true, 'w1', { ...DEFAULT_BROWSE, liked: true }, 'Sam', 'u1');
    expect(write).toHaveBeenCalledWith('w1', { ...DEFAULT_BROWSE, liked: true }, 'u1');
    expect(startVisitFor(true, 'w1', { presets: null, tags: [] }, 'u1').setterName).toBe('Sam');
  });
  it('with remember false touches neither: a past version never changes the current list', () => {
    persistVisit(false, 'w1', { ...DEFAULT_BROWSE, liked: true }, 'Sam', 'u1');
    expect(write).not.toHaveBeenCalled();
    expect(startVisitFor(true, 'w1', { presets: null, tags: [] }, 'u1').setterName).toBeNull();
  });
});

describe('startVisitFor', () => {
  it('with remember false is the defaults and reads no stored filter, whatever is stored or visited', () => {
    persistVisit(true, 'w1', { ...DEFAULT_BROWSE, liked: true }, 'Sam', 'u1');
    expect(startVisitFor(false, 'w1', { presets: null, tags: [] }, 'u1')).toEqual({ state: DEFAULT_BROWSE, setterName: null });
  });
  it('with remember true is what the session left, else the stored filters', () => {
    expect(startVisitFor(true, 'w2', { presets: null, tags: [] }, 'u1').state.liked).toBe(true);
  });
});
