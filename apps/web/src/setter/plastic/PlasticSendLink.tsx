// On the board, under Publish day: the owner's way to Send to Plastic, as words and a chevron (a way somewhere, not a
// second main button). Nobody else sees it: the server answers 404 to anyone but an owner.
import { Link } from '@tanstack/react-router';
import type { SetterDay } from '@vekt/shared';
import { RemixIcon } from '../../design/remixIcons';
import { usePlasticAccess } from './apiPlastic';

export function PlasticSendLink({ slug, day }: { slug: string; day: SetterDay }) {
  const access = usePlasticAccess(slug);
  if (!access.data || !day.walls.some((w) => w.set?.status === 'pending')) return null;
  return (
    <Link to="/setter/$gym/plastic/$date" params={{ gym: slug, date: day.date }} className="inline-flex min-h-11 items-center gap-0.5 self-start text-[15px] font-semibold text-[#A9A8B0]" data-plastic-link>
      Send to Plastic
      <RemixIcon name="arrowRightS" className="size-5" />
    </Link>
  );
}
