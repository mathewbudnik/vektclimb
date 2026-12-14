// Native feel for the iOS app: status bar follows the theme, haptics, and links that leave the app.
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

export const nativeHaptic = async (kind: 'light' | 'medium' | 'success' | 'selection'): Promise<void> => {
  if (!isNative()) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    if (kind === 'selection') {
      // iOS only plays selectionChanged inside a started selection.
      await Haptics.selectionStart();
      await Haptics.selectionChanged();
      await Haptics.selectionEnd();
    } else if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
    else await Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  } catch {
    // no haptics engine (simulator): nothing to feel
  }
};

const followTheme = async () => {
  const { StatusBar, Style } = await import('@capacitor/status-bar');
  // Capacitor names the style by background: Style.Dark is light text for a dark page.
  const apply = () =>
    void StatusBar.setStyle({ style: document.documentElement.dataset.theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {});
  apply();
  new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
};

export const installNativeFeel = (): void => {
  if (!isNative()) return;
  document.addEventListener('click', onClick);
  void followTheme().catch(() => {});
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
