// Someone took a piece from you: the piece in the taker's ink, the way back, and a red edge.
import type { RaidCard as RaidCardData } from '@vekt/shared';
import { WallDrawing } from '../WallDrawing';
import { age, card as cardClass, inkOf, quiet, type CardProps } from './parts';

/** The piece on the map, as the inbox's lost-wall row opens it (push/compose.ts urlOf). */
export const raidHref = (card: RaidCardData) => `/?gym=${card.gym}&wall=${encodeURIComponent(card.wallId)}`;

export function RaidCard({ card, now, go }: CardProps<RaidCardData> & { go: (href: string) => void }) {
  const href = raidHref(card);
  return (
    <article data-feed-card="raid" className={`${cardClass} border-l-4`} style={{ borderLeftColor: 'var(--vermilion)' }}>
      <div className="flex items-start gap-3">
        <div className="w-28 shrink-0">
          <WallDrawing gym={card.gym} wallIds={[card.wallId]} inks={{ [card.wallId]: inkOf(card.taker, false) }} outline={[card.wallId]} height={72} />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-[15px] font-bold">
            {card.taker.name} took {card.pieceName} from you
          </p>
          <p className={quiet}>
            {age(card.at, now)}. {card.note}
          </p>
        </div>
      </div>
      <a
        href={href}
        data-take-back
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          go(href);
        }}
        className="vekt-press inline-flex min-h-11 items-center self-start rounded-xl bg-indigo px-4 text-[14px] font-bold text-white"
      >
        Take it back
      </a>
    </article>
  );
}
