import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', () => ({
  Navigate: () => null,
  Link: ({ children, to, search, ...rest }: { children: unknown; to: string; search?: Record<string, string | number> }) => (
    <a href={search ? `${to}?${new URLSearchParams(Object.entries(search).map(([k, v]) => [k, String(v)]))}` : to} {...(rest as object)}>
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
    expect(html).toMatch(/<a href="\/onboarding\?account=1" data-welcome-signin[^>]*>I have an account</);
    expect(html).toMatch(/<a href="\/onboarding" data-welcome-start[^>]*>Get started</);
  });
});
