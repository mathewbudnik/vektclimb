// Back for the problem screens. `history.length` counts entries from before the app (a new tab, a shared link), so the router's own
// "is there an app entry before this one" decides; otherwise it goes to `fallback` through the router, where the leave guard can stop it.
import { useRouter } from '@tanstack/react-router';
import { Icon } from '../design/icons';

export const backTarget = (history: { canGoBack: () => boolean }, fallback: string): 'back' | string => (history.canGoBack() ? 'back' : fallback);

export function SprayBack({ go, fallback }: { go: (href: string) => void; fallback: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => {
        const t = backTarget(router.history, fallback);
        if (t === 'back') router.history.back();
        else go(t);
      }}
      className="vekt-press grid size-11 place-items-center outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg"
    >
      <Icon name="arrowLeft" className="size-6" />
    </button>
  );
}
