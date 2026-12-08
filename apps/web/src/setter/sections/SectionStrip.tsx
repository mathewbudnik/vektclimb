// Round 4 slot (track S): a boulder wall's line cut into its stretches, with initials on the taken ones; tapping an open one
// claims it. Renders nothing until track S fills it.
import type { SetterDay } from '@vekt/shared';

type Props = { slug: string; wall: SetterDay['walls'][number]; me: string; admin: boolean; onClaim: (stretch: number) => void };

export function SectionStrip(_: Props) {
  return null;
}
