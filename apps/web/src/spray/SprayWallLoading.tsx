// The spray wall's loading frame: the same header and Back button as the loaded screen, so nothing jumps.
import { useRouter } from '@tanstack/react-router';
import { Frame } from '../design/Frame';
import { BackButton } from '../gympage/GymPageLoading';

export function SprayWallLoading() {
  const router = useRouter();
  const go = (href: string) => void router.navigate({ href });
  return (
    <Frame title="Spray wall" back={<BackButton go={go} />}>
      <p className="px-4 py-6 text-[15px] text-fg-muted" aria-busy="true">Loading the spray wall</p>
    </Frame>
  );
}
