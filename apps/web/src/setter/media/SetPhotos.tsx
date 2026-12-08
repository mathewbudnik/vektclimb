// Round 3 seam: track M (photos and video) fills this in. It renders nothing until then,
// so the host screen never has to change when that track lands.
import type { SetterRole, SetterSet, SetterWall } from '@vekt/shared';

type Props = { slug: string; wall: SetterWall; set: SetterSet | null; role: SetterRole };

export function SetPhotos(_props: Props) {
  return null;
}
