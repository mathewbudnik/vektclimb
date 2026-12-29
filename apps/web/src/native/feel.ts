// Native feel for the iOS app: status bar, haptics, and links that leave the app.
// Every plugin is a dynamic import, so the web build never loads them.
import { API_BASE, isNative } from './platform';

type Link = Pick<HTMLAnchorElement, 'href' | 'target' | 'hasAttribute'>;

const SYSTEM_SCHEMES = new Set(['mailto:', 'tel:']);

/**
 * Where a tapped link should go outside the WebView, or null to let the page handle it.
 * mailto:/tel: go to the system. Other-origin http(s) links, and same-origin links that open a new tab
 * or hit /api (a WebView can't open a tab), go to the in-app browser against the real site.
 */
export const externalHref = (a: Link, origin: string = location.origin, base: string = API_BASE): string | null => {
  if (a.hasAttribute('download')) return null;
  let url: URL;
  try {
    url = new URL(a.href);
  } catch {
    return null;
  }
  if (SYSTEM_SCHEMES.has(url.protocol)) return url.href;
  // URL.origin is "null" for capacitor://, so compare scheme and host.
  if (`${url.protocol}//${url.host}` === origin) {
    const path = url.pathname + url.search + url.hash;
    return a.target === '_blank' || url.pathname.startsWith('/api/') ? base + path : null;
  }
  if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
  return null;
};

/** Opens a page in SFSafariViewController. */
export const openInBrowser = async (url: string): Promise<void> => {
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
};

const onClick = (e: MouseEvent) => {
  if (e.defaultPrevented || e.button !== 0) return;
  const a = (e.target as Element | null)?.closest?.('a');
  if (!a) return;
  const url = externalHref(a);
  if (!url) return;
  e.preventDefault();
  if (SYSTEM_SCHEMES.has(new URL(url).protocol)) window.location.href = url;
  else void openInBrowser(url);
};

export const nativeHaptic = async (kind: 'light' | 'medium' | 'heavy' | 'success' | 'selection'): Promise<void> => {
  if (!isNative()) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    if (kind === 'selection') {
      // iOS only plays selectionChanged inside a started selection.
      await Haptics.selectionStart();
      await Haptics.selectionChanged();
      await Haptics.selectionEnd();
    } else if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
    else await Haptics.impact({ style: kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  } catch {
    // no haptics engine (simulator): nothing to feel
  }
};

/**
 * A run of small ticks close together. One started selection serves them all, so each tick is a single call to the phone:
 * `nativeHaptic('selection')` makes three, and a new haptics engine every time, too slow for one every 60 ms.
 */
export const nativeTicks = (): { tick: () => void; end: () => void } => {
  if (!isNative()) return { tick: () => {}, end: () => {} };
  const started = import('@capacitor/haptics').then(async ({ Haptics }) => {
    await Haptics.selectionStart();
    return Haptics;
  });
  return {
    tick: () => void started.then((h) => h.selectionChanged()).catch(() => {}),
    end: () => void started.then((h) => h.selectionEnd()).catch(() => {}),
  };
};

// Capacitor names the style by background: Style.Dark is light text for a dark page, and the app is dark only.
const darkStatusBar = async () => {
  const { StatusBar, Style } = await import('@capacitor/status-bar');
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
};

export const installNativeFeel = (): void => {
  if (!isNative()) return;
  document.addEventListener('click', onClick);
  void darkStatusBar().catch(() => {});
};

let splashHidden = false;

const hideSplashNow = (): void => {
  if (splashHidden) return;
  splashHidden = true;
  import('@capacitor/splash-screen')
    .then(({ SplashScreen }) => SplashScreen.hide())
    .catch(() => {
      splashHidden = false; // let the fallback try again
    });
};

/** Hides the launch screen after 3 s whatever happens, so it can never stick. Call before any startup await. */
export const armSplashFallback = (): void => {
  if (isNative()) setTimeout(hideSplashNow, 3000);
};

/** Hides the launch screen after the first frame of the app (capacitor.config sets launchAutoHide: false). */
export const hideSplash = (): void => {
  if (isNative()) requestAnimationFrame(hideSplashNow);
};
