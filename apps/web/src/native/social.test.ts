import type { Providers } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { visibleProviders } from './social';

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
