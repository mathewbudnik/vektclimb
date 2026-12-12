import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SignInForm } from './SignIn';

let providers: Record<string, boolean> = {};
vi.mock('../session', () => ({
  ApiError: class extends Error {},
  googleSignIn: vi.fn(),
  sendEmailCode: vi.fn(),
  signInWithCode: vi.fn(),
  useProviders: () => ({ data: providers }),
}));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('./api', () => ({ useSetterMe: () => ({ data: null }) }));

const html = (p: Record<string, boolean>) => {
  providers = p;
  return renderToStaticMarkup(<SignInForm />);
};

describe('the setter sign-in screen', () => {
  it('offers Google, not an emailed code, when only Google is on (the live site)', () => {
    const out = html({ google: true, emailOtp: false, devSignIn: false });
    expect(out).toContain('Continue with Google');
    expect(out).not.toContain('Email me a code');
  });

  it('offers the emailed code when it is on', () => {
    const out = html({ google: true, emailOtp: true, devSignIn: false });
    expect(out).toContain('Email me a code');
    expect(out).not.toContain('Continue with Google');
  });
});
