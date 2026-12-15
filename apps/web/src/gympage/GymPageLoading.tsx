// The gym page's loading frame: the same header and Back button as the loaded page, so nothing jumps.
import { useRouter } from '@tanstack/react-router';
import { RemixIcon } from '../design/remixIcons';
import { GlassBack, SprayFrame, useSprayGlass } from '../spray/glass';

export function BackButton({ go }: { go: (href: string) => void }) {
  const router = useRouter();
  const glass = useSprayGlass();
  // Map-first: the router's own history decides, as spray/SprayBack.tsx does. history.length also counts the pages before
  // a shared link, so from a cold link to a spray wall Back left the app instead of going to the map.
  const back = () => ((glass ? router.history.canGoBack() : window.history.length > 1) ? router.history.back() : go('/'));
  if (glass) return <GlassBack onBack={back} />;
  return (
    <button type="button" aria-label="Back" onClick={back} className="vekt-press grid size-11 place-items-center">
      <RemixIcon name="arrowLeft" className="size-6" />
    </button>
  );
}

export function GymPageLoading() {
  const router = useRouter();
  const go = (href: string) => void router.navigate({ href });
  return (
    <SprayFrame name="loading" title="Gym page" back={<BackButton go={go} />}>
      <p className="px-4 py-6 text-[15px] text-fg-muted" aria-busy="true">Loading the gym page</p>
    </SprayFrame>
  );
}
