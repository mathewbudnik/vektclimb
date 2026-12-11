// Turns this device's push on and off: the service worker, the browser subscription, and the server's copy.
// In the iOS app the native plugin (native/push.ts) stands in for the service worker.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isNative } from '../native/platform';
import { enableNativePush, nativePushState, releaseNativePush, syncNativePush } from '../native/push';
import { ME_KEY } from '../session';
import { fetchPushKey, postSubscribe, postUnsubscribe } from './api';
import { pushSupport, readPushEnv, type PushState } from './support';

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** Asks permission, subscribes with the server's key and saves the subscription. Does nothing if permission isn't granted; undoes the browser subscription if the save fails. */
export async function enablePush(): Promise<void> {
  if (isNative()) return enableNativePush();
  const key = await fetchPushKey(); // before the browser asks, so nobody grants permission to a server that can't send
  if (!key) throw new Error('push is not set up on this server');
  if ((await Notification.requestPermission()) !== 'granted') return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) });
  const { endpoint, keys } = subscription.toJSON();
  try {
    if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('subscription has no keys');
    await postSubscribe({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
  } catch (err) {
    await subscription.unsubscribe().catch(() => false); // a subscription the server doesn't know about would look like push is on
    throw err;
  }
}

async function unsubscribeFrom(registration: ServiceWorkerRegistration): Promise<void> {
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await postUnsubscribe(endpoint);
}

/** Drops this device's subscription in the browser and on the server. */
export async function disablePush(): Promise<void> {
  if (isNative()) return releaseNativePush();
  await unsubscribeFrom(await navigator.serviceWorker.ready);
}

const RELEASE_WAIT_MS = 3000;

/** Before signing out: drops this device's push so the next player never gets the last one's. Never waits on a missing worker, and gives up after a few seconds. */
export async function releasePush(): Promise<void> {
  if (isNative()) {
    await Promise.race([releaseNativePush(), new Promise((resolve) => setTimeout(resolve, RELEASE_WAIT_MS))]);
    return;
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const release = navigator.serviceWorker.getRegistration().then((registration) => registration && unsubscribeFrom(registration));
  await Promise.race([release, new Promise((resolve) => setTimeout(resolve, RELEASE_WAIT_MS))]);
}

/**
 * Whether this device is on for whoever is signed in now. A held subscription is saved again, which moves it
 * to this player if someone else subscribed it; if that save fails, it isn't on.
 */
export async function syncSubscription(): Promise<boolean> {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return false;
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) return false;
  try {
    await postSubscribe({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
    return true;
  } catch {
    return false;
  }
}

/** Whether the server can send at all. If the check itself fails, assume it can: a blip shouldn't hide the switch. */
async function serverCanSend(): Promise<boolean> {
  try {
    return (await fetchPushKey()) !== null;
  } catch {
    return true;
  }
}

/**
 * What push looks like on this device now, and whether it is on for whoever is signed in. `sync: false` never
 * saves a held subscription or token. In the app, iOS answers: it is never 'install-needed' or 'off'.
 */
export async function lookAtDevice(sync: boolean): Promise<{ state: PushState; on: boolean }> {
  if (isNative()) {
    const native = await nativePushState();
    if (native === 'unavailable') return { state: 'unsupported', on: false };
    return { state: native === 'denied' ? 'denied' : 'ready', on: native === 'on' && sync && (await syncNativePush()) };
  }
  const browser = pushSupport(readPushEnv());
  const state = browser === 'ready' || browser === 'install-needed' ? ((await serverCanSend()) ? browser : 'off') : browser;
  return { state, on: state === 'ready' && sync && (await syncSubscription()) };
}

/** Whether the climber has said no for good: iOS's answer in the app (a WKWebView has no Notification), the browser's on the web. */
export async function pushDenied(): Promise<boolean> {
  if (isNative()) return (await nativePushState()) === 'denied';
  return typeof Notification !== 'undefined' && Notification.permission === 'denied';
}

const canRegister = () => typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator;

/**
 * `checked` turns true once the first look at this device's subscription is done, so 'ready' vs 'on' can be trusted.
 * `sync: false` (nobody signed in) never saves a held subscription to the server; the look runs again when it turns true.
 */
export function usePush({ sync = true }: { sync?: boolean } = {}): {
  state: PushState;
  checked: boolean;
  /** Resolves true when this device ends up on. */
  enable(): Promise<boolean>;
  disable(): Promise<boolean>;
  busy: boolean;
} {
  const qc = useQueryClient();
  // In the app, iOS decides; until the first look, 'ready' (a WKWebView would read as an iPhone outside the Home Screen).
  const [support, setSupport] = useState<PushState>(() => (isNative() ? 'ready' : pushSupport(readPushEnv())));
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const latest = useRef(0);

  /** Whether this device is on now. Only the newest look sets state, so a slow earlier one can't undo a later one. */
  const refresh = useCallback(async (): Promise<boolean> => {
    const look = ++latest.current;
    try {
      const { state: next, on } = await lookAtDevice(sync);
      if (look === latest.current) {
        setSupport(next);
        setSubscribed(on);
      }
      return on;
    } finally {
      if (look === latest.current) setChecked(true);
    }
  }, [sync]);

  useEffect(() => {
    setChecked(false);
    if (isNative()) return void refresh().catch(() => {});
    if (!canRegister()) return setChecked(true);
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(refresh, () => setChecked(true)).catch(() => {});
  }, [refresh]);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      let on = false;
      try {
        await action();
      } finally {
        on = await refresh().catch(() => false);
        await qc.invalidateQueries({ queryKey: ME_KEY });
        setBusy(false);
      }
      return on;
    },
    [qc, refresh],
  );

  return {
    state: support === 'ready' && subscribed ? 'on' : support,
    checked,
    enable: useCallback(() => run(enablePush), [run]),
    disable: useCallback(() => run(disablePush), [run]),
    busy,
  };
}
