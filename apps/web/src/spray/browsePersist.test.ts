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

describe('the hold filter and the photo', () => {
  const H = '11111111-1111-4111-8111-111111111111';
  const noKnown = { presets: null, tags: [] };
  it('a visit on the same photo keeps its hold filter', () => {
    persistVisit(true, 'w1', { ...DEFAULT_BROWSE, hold: H }, null, 'u1', 'p1');
    expect(startVisitFor(true, 'w1', noKnown, 'u1', 'p1').state.hold).toBe(H);
  });
  it('a visit left on an older photo drops the hold when the wall has a new photo, and keeps the rest', () => {
    persistVisit(true, 'w1', { ...DEFAULT_BROWSE, hold: H, liked: true }, 'Sam', 'u1', 'p1');
    const v = startVisitFor(true, 'w1', noKnown, 'u1', 'p2');
    expect(v.state.hold).toBeNull();
    expect(v.state.liked).toBe(true);
    expect(v.setterName).toBe('Sam');
  });
  it('a visit with no photo recorded keeps what it has', () => {
    persistVisit(true, 'w1', { ...DEFAULT_BROWSE, hold: H }, null, 'u1');
    expect(startVisitFor(true, 'w1', noKnown, 'u1', 'p2').state.hold).toBe(H);
  });
});

