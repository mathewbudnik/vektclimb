import type { Providers } from '@vekt/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capgo/capacitor-social-login', () => ({
  SocialLogin: {
    initialize: async () => {},
    login: async () => ({ result: { idToken: 'id-token', authorizationCode: 'apple-code' } }),
  },
}));

import { nativeSocialSignIn, visibleProviders } from './social';

afterEach(() => vi.unstubAllGlobals());

const p = (on: Partial<Providers>): Providers => ({ google: false, magicLink: false, preview: false, apple: false, emailOtp: false, devSignIn: false, ...on });
const ALL = p({ google: true, apple: true, emailOtp: true });

describe('visibleProviders', () => {
  it('native without Apple hides Google (App Review 4.8)', () => {
    expect(visibleProviders(p({ google: true, emailOtp: true }), true)).toEqual(['emailOtp']);
  });

  it('native with everything on: Apple first, then Google, then the emailed code', () => {
    expect(visibleProviders(ALL, true)).toEqual(['apple', 'google', 'emailOtp']);
  });

  it('web shows Google and the emailed code, never Apple', () => {
    expect(visibleProviders(ALL, false)).toEqual(['google', 'emailOtp']);
  });

  it('shows nothing when every method is off', () => {
    expect(visibleProviders(p({}), true)).toEqual([]);
    expect(visibleProviders(p({}), false)).toEqual([]);
  });
});

describe('nativeSocialSignIn with Apple', () => {
  // The code is how deletion revokes Apple's tokens later (Apple asks for that); a network blip must not lose it.
  it('sends the authorization code a second time when the first send fails, and still signs in', async () => {
    const codes: number[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url !== '/api/auth/apple/code') return new Response('{}');
        codes.push(codes.length);
        if (codes.length === 1) throw new TypeError('network');
        return new Response(null, { status: 204 });
      }),
    );
    await nativeSocialSignIn('apple');
    expect(codes).toHaveLength(2);
  });

  // A second exchange of a code Apple already took may revoke what the first one issued: only a send that never got an
  // answer is tried again (native-ready-23).
  it.each([
    ['an answered failure', () => new Response('{}', { status: 502 })],
    ['a timeout', () => Promise.reject(new DOMException('timed out', 'TimeoutError'))],
  ])('sends the code once after %s', async (_, answer) => {
    let codes = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url !== '/api/auth/apple/code') return new Response('{}');
        codes++;
        return answer();
      }),
    );
    await nativeSocialSignIn('apple');
    expect(codes).toBe(1);
  });
});
