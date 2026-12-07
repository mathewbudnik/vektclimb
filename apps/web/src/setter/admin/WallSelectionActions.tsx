// Round 3 seam: track A (gym admin) fills this in. It renders nothing until then,
// so the host screen never has to change when that track lands.
import type { SetterRole, SetterSet, SetterWall } from '@vekt/shared';

type Props = { slug: string; role: SetterRole; wall: SetterWall; set: SetterSet | null; selectedIds: string[]; clearSelection: () => void; refresh: () => void };

export function WallSelectionActions(_props: Props) {
  return null;
}
