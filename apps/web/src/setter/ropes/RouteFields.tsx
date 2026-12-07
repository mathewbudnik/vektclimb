// Round 3 seam: track R (ropes) fills this in. It renders nothing until then,
// so the host screen never has to change when that track lands.
import type { SetterClimb } from '@vekt/shared';

type Props = { slug: string; wallId: string; climb: SetterClimb; readOnly: boolean; onSaved: () => void };

export function RouteFields(_props: Props) {
  return null;
}
