// Back for the problem screens. `history.length` counts entries from before the app (a new tab, a shared link), so the router's own
// "is there an app entry before this one" decides; otherwise it goes to `fallback` through the router, where the leave guard can stop it.
import { useRouter } from '@tanstack/react-router';
import { RemixIcon } from '../design/remixIcons';
import { GlassBack, useSprayGlass } from './glass';

export const backTarget = (history: { canGoBack: () => boolean }, fallback: string): 'back' | string => (history.canGoBack() ? 'back' : fallback);

/**
 * What back does on a problem screen: the app's earlier entry, else `fallback`. The map-first problem sheet's close does the same.
 * `first`: a screen with steps steps back one itself, answering true, and is left only from its first step.
 */
export function useSprayLeave(go: (href: string) => void, fallback: string, first?: () => boolean): () => void {
  const router = useRouter();
  return () => {
    if (first?.()) return;
    const t = backTarget(router.history, fallback);
    if (t === 'back') router.history.back();
    else go(t);
  };
}

/** After a save or a delete: the app's earlier entry, else `fallback` in place of this one, so Back never shows the same page twice. */
export function useSprayDone(go: (href: string, opts?: { replace?: boolean }) => void): (fallback: string) => void {
  const router = useRouter({ warn: false });
  return (fallback) => {
    if (router && backTarget(router.history, fallback) === 'back') router.history.back();
    else go(fallback, { replace: true });
  };
}

export function SprayBack({ go, fallback, first }: { go: (href: string) => void; fallback: string; first?: () => boolean }) {
  const glass = useSprayGlass();
  const back = useSprayLeave(go, fallback, first);
  if (glass) return <GlassBack onBack={back} />;
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={back}
      className="vekt-press grid size-11 place-items-center outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg"
    >
      <RemixIcon name="arrowLeft" className="size-6" />
    </button>
  );
}
