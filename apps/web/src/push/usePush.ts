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

/** Asks permission, subscribes with the server's key and saves the subscription. Does nothing if permission isn't granted. */
export async function enablePush(): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') return;
  const key = await fetchPushKey();
  if (!key) throw new Error('push is not set up on this server');
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) });
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('subscription has no keys');
  await postSubscribe({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
}

/** Drops this device's subscription in the browser and on the server. */
export async function disablePush(): Promise<void> {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await postUnsubscribe(endpoint);
}

const canRegister = () => typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator;

export function usePush(): { state: PushState; enable(): Promise<void>; disable(): Promise<void>; busy: boolean } {
  const qc = useQueryClient();
  const [support, setSupport] = useState<PushState>(() => pushSupport(readPushEnv()));
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const next = pushSupport(readPushEnv());
    setSupport(next);
    if (next !== 'ready') return setSubscribed(false);
    const registration = await navigator.serviceWorker.ready;
    setSubscribed((await registration.pushManager.getSubscription()) !== null);
  }, []);

  useEffect(() => {
    if (!canRegister()) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(refresh, () => {});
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
    enable: useCallback(() => run(enablePush), [run]),
    disable: useCallback(() => run(disablePush), [run]),
    busy,
  };
}
