// Round 4 slot (track P): one button on the board that publishes every wall set that day. Renders nothing until track P fills it.
import type { SetterDay } from '@vekt/shared';

type Props = { slug: string; date: string; day: SetterDay };

export function PublishDayButton(_: Props) {
  return null;
}
