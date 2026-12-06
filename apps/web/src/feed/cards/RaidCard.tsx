// Someone took a piece from you: who, the piece in the taker's ink, a rival-red line saying how to get it back, and the way back.
import type { RaidCard as RaidCardData } from '@vekt/shared';
import { WallDrawing } from '../WallDrawing';
import { Avatar, Header, age, card as cardClass, gymName, inkOf, title, type CardProps } from './parts';

/** The piece on the map, as the inbox's lost-wall row opens it (push/compose.ts urlOf). */
export const raidHref = (card: RaidCardData) => `/?gym=${card.gym}&wall=${encodeURIComponent(card.wallId)}`;

export function RaidCard({ card, now, go }: CardProps<RaidCardData> & { go: (href: string) => void }) {
  const href = raidHref(card);
  return (
    <article data-feed-card="raid" className={`${cardClass} pb-3.5`}>
      <Header avatar={<Avatar name={card.taker.name} you={false} />} name={card.taker.name} meta={`${gymName(card.gym)} · ${age(card.at, now)}`} />
      <h3 className={title}>Took {card.pieceName} from you</h3>
      {card.note && <p className="px-4 pt-1 text-[13px] text-ink-vermilion-text">{card.note}</p>}
      <div className="pt-3">
        <WallDrawing gym={card.gym} wallIds={[card.wallId]} inks={{ [card.wallId]: inkOf(card.taker, false) }} outline={[card.wallId]} height={120} />
      </div>
      <a
        href={href}
        data-take-back
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          go(href);
        }}
        className="vekt-cta mx-4 mt-3.5 self-start text-[15px]"
      >
        Take it back
      </a>
    </article>
  );
}
