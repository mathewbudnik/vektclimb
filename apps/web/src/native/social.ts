// Native Apple and Google sign-in sheets for the iOS app. session.ts loads this file with a dynamic
// import, and this file loads the plugin the same way, so the web build never pulls it in.
import type { Providers } from '@vekt/shared';
import { post } from '../session';

export type SignInMethod = 'apple' | 'google' | 'emailOtp';

/**
 * The sign-in buttons to show, in order. In the app, Google appears only next to Apple (App Review 4.8).
 * Preview sign-in is handled on its own.
 */
export const visibleProviders = (p: Providers, native: boolean): SignInMethod[] => {
  const list: SignInMethod[] = [];
  if (native) {
    if (p.apple) list.push('apple');
    if (p.google && p.apple) list.push('google');
  } else if (p.google) {
    list.push('google');
  }
  if (p.emailOtp) list.push('emailOtp');
  return list;
};

const GOOGLE_IOS_CLIENT_ID = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID;

/** The native Google sheet needs the iOS client ID at build time; without it the button stays hidden. */
export const NATIVE_GOOGLE_READY = !!GOOGLE_IOS_CLIENT_ID;

let ready: Promise<typeof import('@capgo/capacitor-social-login').SocialLogin> | undefined;

/** Loads the plugin and initializes it once per app run. A failed start is retried on the next tap. */
const plugin = () => {
  ready ??= import('@capgo/capacitor-social-login').then(async ({ SocialLogin }) => {
    await SocialLogin.initialize({
      // iOS needs no client ID. useProperTokenExchange makes the result carry authorizationCode
      // (no network call on iOS; the worker exchanges it for revocation).
      apple: { redirectUrl: '', useProperTokenExchange: true },
      ...(GOOGLE_IOS_CLIENT_ID ? { google: { iOSClientId: GOOGLE_IOS_CLIENT_ID } } : {}),
    });
    return SocialLogin;
  });
  ready.catch(() => (ready = undefined));
  return ready;
};

/** A random nonce. The sheet puts it in the ID token as given, and the server compares it the same way. */
const makeNonce = (): string => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');

const isCancel = (err: unknown): boolean => (err as { code?: unknown } | null)?.code === 'USER_CANCELLED';

/** Shows the Apple or Google sheet and signs in with its ID token. Cancelling resolves quietly. */
export async function nativeSocialSignIn(provider: 'apple' | 'google'): Promise<void> {
  const SocialLogin = await plugin();
  const nonce = makeNonce();
  try {
    if (provider === 'apple') {
      const { result } = await SocialLogin.login({ provider: 'apple', options: { scopes: ['email', 'name'], nonce } });
      if (!result.idToken) throw new Error('apple: no id token');
      await post('/api/auth/sign-in/social', { provider: 'apple', idToken: { token: result.idToken, nonce } });
      // For revoking Apple's tokens when the account is deleted. Best effort: a blip here leaves deletion nothing to
      // revoke, so a send that got no answer at all (fetch threw a TypeError) goes again once. Never after an answer
      // or a timeout: the first exchange may have reached Apple, and Apple may revoke tokens from a code used twice.
      if (result.authorizationCode) {
        const sendCode = () => post('/api/auth/apple/code', { code: result.authorizationCode });
        await sendCode()
          .catch((e: unknown) => (e instanceof TypeError ? sendCode() : undefined))
          .catch(() => {});
      }
    } else {
      const { result } = await SocialLogin.login({ provider: 'google', options: { nonce } });
      if (result.responseType !== 'online' || !result.idToken) throw new Error('google: no id token');
      const accessToken = result.accessToken?.token;
      await post('/api/auth/sign-in/social', {
        provider: 'google',
        idToken: { token: result.idToken, nonce, ...(accessToken ? { accessToken } : {}) },
      });
    }
  } catch (err) {
    if (isCancel(err)) return;
    throw err;
  }
}
