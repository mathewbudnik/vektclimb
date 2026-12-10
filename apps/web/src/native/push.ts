// Push in the iOS app (spec 2026-12-06 §4): iOS permission, the APNs device token, and taps on a notification.
// The plugin is a dynamic import, so the web build never loads it. usePush calls these in place of the
// service-worker path when the app runs natively.
import { Capacitor } from '@capacitor/core';
import { postNativeRelease, postNativeToken } from '../push/api';
import { isNative } from './platform';

// 'unavailable': Android has no push yet (the server only sends through APNs), so the app never asks or registers.
export type NativePushState = 'ready' | 'on' | 'denied' | 'unavailable';
const pushUnavailable = () => Capacitor.getPlatform() !== 'ios';

// Resolves the module, never the plugin: Capacitor's plugin is a proxy whose every property (`then` too) is a
// method, so a promise resolved with it, or an `await` of it, never settles. Destructure it after the await.
const load = () => import('@capacitor/push-notifications');
type Plugin = Awaited<ReturnType<typeof load>>['PushNotifications'];

/** The token this app last saved to the server, so it can be released at sign-out. */
const TOKEN_KEY = 'vekt.nativePushToken';
const REGISTER_WAIT_MS = 10_000;

const savedToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};
const saveToken = (token: string | null) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage blocked: release at sign-out won't know the token; the server drops it when APNs says it's gone
  }
};

/** Registers with APNs and resolves the device token. Both listeners are in place before register() runs. */
async function registerToken(push: Plugin): Promise<string> {
  const handles: { remove(): Promise<void> }[] = [];
  try {
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('apns registration timed out')), REGISTER_WAIT_MS);
      const done = (fn: () => void) => (clearTimeout(timer), fn());
      void (async () => {
        handles.push(await push.addListener('registration', (t) => done(() => resolve(t.value))));
        handles.push(await push.addListener('registrationError', (e) => done(() => reject(new Error(e.error)))));
        await push.register();
      })().catch((err) => done(() => reject(err)));
    });
  } finally {
    for (const h of handles) void h.remove().catch(() => {});
  }
}

/** Registers (iOS may hand out a new token) and saves the token for whoever is signed in; a replaced token is released. */
async function registerAndSave(push: Plugin): Promise<void> {
  const token = await registerToken(push);
  await postNativeToken(token);
  const old = savedToken();
  saveToken(token);
  if (old && old !== token) await postNativeRelease(old).catch(() => {});
}

/** 'on' once iOS allows notifications and this app has saved a token; 'denied' when the climber said no. */
export async function nativePushState(): Promise<NativePushState> {
  if (pushUnavailable()) return 'unavailable';
  const { PushNotifications: push } = await load();
  const { receive } = await push.checkPermissions();
  if (receive === 'denied') return 'denied';
  return receive === 'granted' && savedToken() ? 'on' : 'ready';
}

/** Asks iOS (once; later calls just read the answer), then registers and saves the token. Does nothing if not allowed. */
export async function enableNativePush(): Promise<void> {
  if (pushUnavailable()) return;
  const { PushNotifications: push } = await load();
  let { receive } = await push.checkPermissions();
  if (receive === 'prompt' || receive === 'prompt-with-rationale') ({ receive } = await push.requestPermissions());
  if (receive !== 'granted') return;
  await registerAndSave(push);
}

/** On each look while signed in: registers again and saves the token for this player. True when it is saved. */
export async function syncNativePush(): Promise<boolean> {
  if (pushUnavailable()) return false;
  try {
    const { PushNotifications: push } = await load();
    await registerAndSave(push);
    return true;
  } catch {
    return false;
  }
}

/**
 * Sign-out, or push switched off: the server forgets this device's token for this player, and the device
 * unregisters from APNs, so the last player's pushes stop even if the server never hears the release.
 */
export async function releaseNativePush(): Promise<void> {
  const token = savedToken();
  if (!token) return;
  saveToken(null);
  // First, so a slow or failed post (sign-out gives up after 3 s) can't leave this device getting their pushes.
  await load()
    .then(({ PushNotifications: push }) => push.unregister())
    .catch(() => {});
  await postNativeRelease(token);
}

/** A tapped notification opens its page. Only in-app paths; a cold start's tap is held by the plugin until this runs. */
export async function installNativePushTaps(go: (url: string) => void): Promise<void> {
  if (!isNative()) return;
  const { PushNotifications: push } = await load();
  await push.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const url = (notification.data as { url?: unknown } | undefined)?.url;
    if (typeof url === 'string' && /^\/(?![/\\])/.test(url)) go(url);
  });
}
