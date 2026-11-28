// Turns this device's push on and off: the service worker, the browser subscription, and the server's copy.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { ME_KEY } from '../session';
import { fetchPushKey, postSubscribe, postUnsubscribe } from './api';
import { pushSupport, readPushEnv, type PushState } from './support';

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** Asks permission, subscribes with the server's key and saves the subscription. Does nothing if permission isn't granted; undoes the browser subscription if the save fails. */
export async function enablePush(): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') return;
  const key = await fetchPushKey();
  if (!key) throw new Error('push is not set up on this server');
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
  await unsubscribeFrom(await navigator.serviceWorker.ready);
}

const RELEASE_WAIT_MS = 3000;

/** Before signing out: drops this device's push so the next player never gets the last one's. Never waits on a missing worker, and gives up after a few seconds. */
export async function releasePush(): Promise<void> {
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

const canRegister = () => typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator;

/** `checked` turns true once the first look at this device's subscription is done, so 'ready' vs 'on' can be trusted. */
export function usePush(): { state: PushState; checked: boolean; enable(): Promise<void>; disable(): Promise<void>; busy: boolean } {
  const qc = useQueryClient();
  const [support, setSupport] = useState<PushState>(() => pushSupport(readPushEnv()));
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = pushSupport(readPushEnv());
      setSupport(next);
      if (next !== 'ready') return setSubscribed(false);
      setSubscribed(await syncSubscription());
    } finally {
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    if (!canRegister()) return setChecked(true);
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(refresh, () => setChecked(true)).catch(() => {});
  }, [refresh]);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      try {
        await action();
      } finally {
        await refresh().catch(() => {});
        await qc.invalidateQueries({ queryKey: ME_KEY });
        setBusy(false);
      }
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
