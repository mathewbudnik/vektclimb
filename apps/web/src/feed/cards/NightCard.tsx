// The gym's night: the whole gym drawn, walls that changed hands outlined, the totals, and one sentence.
import type { NightCard as NightCardData } from '@vekt/shared';
import { WallDrawing } from '../WallDrawing';
import { Stats, card as cardClass, gymName, type CardProps } from './parts';

/** "Thursday" for a YYYY-MM-DD gym day. */
const weekday = (day: string) => new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(Date.parse(`${day}T12:00:00Z`));

export function NightCard({ card }: CardProps<NightCardData>) {
  return (
    <article data-feed-card="night" className={cardClass}>
      <p className="text-[13px] font-semibold text-fg-muted">
        {gymName(card.gym)}, {weekday(card.day)} night
      </p>
      <WallDrawing gym={card.gym} wallIds={card.changedWallIds} inks={{}} outline={card.changedWallIds} whole height={190} />
      <Stats items={[['Climbers', card.climbers], ['Sends', card.sends], ['Pieces taken', card.piecesTaken]]} />
      {card.sentence && <p className="text-[14px]">{card.sentence}</p>}
    </article>
  );
}
