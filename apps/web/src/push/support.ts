// Can this browser get VEKT pushes, and if not, what is in the way.

export type PushEnv = {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  isIOS: boolean;
  isStandalone: boolean;
  permission: NotificationPermission | 'unsupported';
};

/** 'on' and 'off' are never returned here: the hook sets 'on' when a subscription exists and 'off' when the server has no push key. */
export type PushState = 'ready' | 'on' | 'off' | 'denied' | 'install-needed' | 'unsupported';

export function pushSupport(env: PushEnv): PushState {
  if (env.isIOS && !env.isStandalone) return 'install-needed'; // iOS only offers push to a home-screen app
  if (env.permission === 'denied') return 'denied';
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return 'unsupported';
  return 'ready';
}

/** iPadOS asks for the desktop site as a Mac with touch points; an Android browser can claim the same, so it's ruled out. */
export const isIOSDevice = (ua: string, platform: string, maxTouchPoints: number): boolean =>
  /iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1 && !/Android/.test(ua));

/** The browser reads behind pushSupport. */
export function readPushEnv(): PushEnv {
  const hasNotification = typeof Notification !== 'undefined';
  const ua = navigator.userAgent;
  return {
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: typeof PushManager !== 'undefined',
    hasNotification,
    isIOS: isIOSDevice(ua, navigator.platform, navigator.maxTouchPoints),
    isStandalone: matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    permission: hasNotification ? Notification.permission : 'unsupported',
  };
}
