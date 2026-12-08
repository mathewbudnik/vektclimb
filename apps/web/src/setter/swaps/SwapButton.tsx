// Round 4 slot (track W): in the finish sheet of a climb you hold, swap its grade or colour with another climb of the day.
// Renders nothing until track W fills it.
import type { SetterClimb } from '@vekt/shared';

type Props = { slug: string; climb: SetterClimb; onDone: () => void };

export function SwapButton(_: Props) {
  return null;
}
