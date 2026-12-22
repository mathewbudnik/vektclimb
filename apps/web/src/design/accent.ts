/**
 * The beta accent choice is gone (2026-12-22): the app is pink everywhere. A device that once picked Momentum or Soft
 * still has the saved key; main.tsx calls this on load so nothing paints it amber again.
 */
export const ACCENT_KEY = 'vekt.accent';

/** Forget the old choice and drop the attribute it set on <html>. Storage can be blocked: the attribute still goes. */
export function clearOldAccent(): void {
  try {
    localStorage.removeItem(ACCENT_KEY);
  } catch {
    /* private mode: nothing was saved */
  }
  delete document.documentElement.dataset.accent;
}
