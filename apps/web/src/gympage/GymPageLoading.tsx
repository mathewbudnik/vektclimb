// The gym page's loading frame: the same header and Back button as the loaded page, so nothing jumps.
import { useRouter } from '@tanstack/react-router';
import { Frame } from '../design/Frame';
import { Icon } from '../design/icons';

export function BackButton({ go }: { go: (href: string) => void }) {
  const router = useRouter();
  return (
    <button type="button" aria-label="Back" onClick={() => (window.history.length > 1 ? router.history.back() : go('/'))} className="vekt-press grid size-11 place-items-center">
      <Icon name="arrowLeft" className="size-6" />
    </button>
  );
}

export function GymPageLoading() {
  const router = useRouter();
  const go = (href: string) => void router.navigate({ href });
  return (
    <Frame title="Gym page" back={<BackButton go={go} />}>
      <p className="px-4 py-6 text-[15px] text-fg-muted" aria-busy="true">Loading the gym page</p>
    </Frame>
  );
}
