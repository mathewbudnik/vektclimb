// Can this browser get VEKT pushes, and if not, what is in the way.

export type PushEnv = {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  isIOS: boolean;
  isStandalone: boolean;
  permission: NotificationPermission | 'unsupported';
};

/** 'on' is never returned here: the hook sets it when a subscription exists. */
export type PushState = 'ready' | 'on' | 'denied' | 'install-needed' | 'unsupported';

export function pushSupport(env: PushEnv): PushState {
  if (env.isIOS && !env.isStandalone) return 'install-needed'; // iOS only offers push to a home-screen app
  if (env.permission === 'denied') return 'denied';
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return 'unsupported';
  return 'ready';
}

/** The browser reads behind pushSupport. iPadOS reports itself as a Mac with touch points. */
export function readPushEnv(): PushEnv {
  const hasNotification = typeof Notification !== 'undefined';
  const ua = navigator.userAgent;
  return {
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: typeof PushManager !== 'undefined',
    hasNotification,
    isIOS: /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    isStandalone: matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    permission: hasNotification ? Notification.permission : 'unsupported',
  };
}
