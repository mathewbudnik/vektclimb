import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// A sheet is up (/settings). On a wide screen it is the 400 px panel on the left, so the map's right side stays in view.
let wide = true;
vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: wide, addEventListener: () => {}, removeEventListener: () => {} }) });
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => () => {},
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: '/settings' } }),
}));
vi.mock('../session', () => ({ useMe: () => ({ data: undefined }) }));
vi.mock('../gym/GymPicker', () => ({ GymPicker: () => null }));
vi.mock('../setter/SideSwitch', () => ({ SetterSwitch: () => null }));
vi.mock('../log/useLogQueue', () => ({ QueuePill: () => null }));

const { MapFirstHud } = await import('./MapFirstHud');

const turnButtons = () => {
  const html = renderToStaticMarkup(<MapFirstHud away onHome={() => {}} onTurn={() => {}} />);
  return { html, turn: /<div data-turn-buttons[^>]*>/.exec(html)?.[0] ?? '' };
};

describe('MapFirstHud under a sheet', () => {
  it('wide screen: the turn buttons and Whole gym stay beside the side panel', () => {
    wide = true;
    const { html, turn } = turnButtons();
    expect(turn).not.toBe('');
    expect(turn).not.toContain('inert');
    expect(turn).toContain('pointer-events:auto');
    expect(turn).not.toContain('opacity:0');
    expect(html).toContain('aria-label="Whole gym"');
  });

  it('phone: they step aside for the sheet', () => {
    wide = false;
    const { html, turn } = turnButtons();
    expect(turn).toContain('inert');
    expect(html).not.toContain('aria-label="Whole gym"');
  });
});
