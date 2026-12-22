import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', () => ({
  Navigate: () => null,
  Link: ({ children, to, search, state, ...rest }: { children: unknown; to: string; search?: Record<string, string | number>; state?: unknown }) => (
    <a href={search ? `${to}?${new URLSearchParams(Object.entries(search).map(([k, v]) => [k, String(v)]))}` : to} data-state={state ? JSON.stringify(state) : undefined} {...(rest as object)}>
      {children as never}
    </a>
  ),
}));
vi.mock('../session', () => ({ useMe: () => ({ data: undefined }) }));
vi.mock('../gym/storage', () => ({ writeWelcomed: () => {} }));
const { WelcomeScreen } = await import('./Welcome');

describe('the welcome poster', () => {
  it('"I have an account" opens onboarding in its sign-in-only mode; "Get started" opens the full sign-up', () => {
    const html = renderToStaticMarkup(<WelcomeScreen />);
    expect(html).toMatch(/<a href="\/onboarding\?account=1"[^>]* data-welcome-signin[^>]*>I have an account</);
    expect(html).toMatch(/<a href="\/onboarding"[^>]* data-welcome-start[^>]*>Get started</);
  });

  // Onboarding's Close then lands on the map, not back on the poster (fe-climber-15).
  it('both ways into onboarding say they came from the poster', () => {
    const html = renderToStaticMarkup(<WelcomeScreen />);
    expect(html.match(/data-state="\{&quot;fromWelcome&quot;:true\}"/g)).toHaveLength(2);
  });
});
