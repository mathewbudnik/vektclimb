// The spray screens' loading frame: the same header and Back button as the loaded screen, so nothing jumps.
import { useRouter, useRouterState } from '@tanstack/react-router';
import { SprayFrame } from './glass';
import { BackButton } from '../gympage/GymPageLoading';

/** The problem screens say "problem"; the wall screens "spray wall". */
export const loadingFor = (pathname: string): { title: string; line: string } =>
  pathname.startsWith('/spray/gym/') ? { title: 'Spray walls', line: 'Loading spray walls' } : pathname.startsWith('/spray/problem/') ? { title: 'Problem', line: 'Loading the problem' } : { title: 'Spray wall', line: 'Loading the spray wall' };

export function SprayWallLoading() {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const go = (href: string) => void router.navigate({ href });
  const { title, line } = loadingFor(pathname);
  return (
    <SprayFrame name="loading" title={title} back={<BackButton go={go} />}>
      <p className="px-4 py-6 text-[15px] text-fg-muted" aria-busy="true">{line}</p>
    </SprayFrame>
  );
}
