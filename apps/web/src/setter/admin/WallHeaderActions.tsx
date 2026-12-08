// Round 3 seam: track A (gym admin) fills this in. It renders nothing until then,
// so the host screen never has to change when that track lands.
import type { SetterRole, SetterSet, SetterWall } from '@vekt/shared';

type Props = { slug: string; role: SetterRole; wall: SetterWall; set: SetterSet | null; refresh: () => void };

export function WallHeaderActions(_props: Props) {
  return null;
}
