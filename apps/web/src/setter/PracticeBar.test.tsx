import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PracticeBar, practiceGymOf } from './PracticeBar';

let pathname = '/setter';
vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => unknown }) => select({ location: { pathname } }),
  useNavigate: () => vi.fn(),
}));
vi.mock('./api', () => ({ call: vi.fn(), useRefreshSetter: () => vi.fn() }));
vi.mock('./SetterShell', () => ({ primary: '' }));

const at = (p: string) => {
  pathname = p;
  return renderToStaticMarkup(<PracticeBar />);
};

describe('the practice line', () => {
  it('knows a practice address from a real one', () => {
    expect(practiceGymOf('/setter/sst-practice')).toBe('sst-practice');
    expect(practiceGymOf('/setter/sst-practice/wall/p1a2b3c4d-sst-w10')).toBe('sst-practice');
    expect(practiceGymOf('/setter/sst')).toBeNull();
    expect(practiceGymOf('/setter/sst/wall/practice-wall')).toBeNull();
    expect(practiceGymOf('/setter')).toBeNull();
  });

  it('shows on every staff screen of a practice copy', () => {
    for (const p of ['/setter/sst-practice', '/setter/sst-practice/wall/w', '/setter/sst-practice/climb/c', '/setter/sst-practice/assignment', '/setter/sst-practice/settings']) {
      const out = at(p);
      expect(out).toContain('Practice.');
      expect(out).toContain('Nothing here reaches climbers.');
      expect(out).toContain('Copy the real gym again');
    }
  });

  it('never shows in the real gym or on the gym list', () => {
    expect(at('/setter/sst')).toBe('');
    expect(at('/setter/sst/wall/w1')).toBe('');
    expect(at('/setter')).toBe('');
  });
});
