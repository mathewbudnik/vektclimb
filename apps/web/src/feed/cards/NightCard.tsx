// The gym's night: the whole gym drawn, walls that changed hands outlined, the totals, and one sentence.
import type { NightCard as NightCardData } from '@vekt/shared';
import { WallDrawing } from '../WallDrawing';
import { Avatar, Header, Stats, card as cardClass, gymName, title, weekday, type CardProps } from './parts';

export function NightCard({ card }: CardProps<NightCardData>) {
  const gym = gymName(card.gym);
  return (
    <article data-feed-card="night" className={cardClass}>
      <Header avatar={<Avatar name={gym} you={false} />} name={gym} meta={`${weekday(card.day)} night`} />
      {card.sentence && <h3 className={title}>{card.sentence}</h3>}
      <Stats items={[['Climbers', card.climbers], ['Sends', card.sends], ['Pieces taken', card.piecesTaken]]} />
      <WallDrawing gym={card.gym} wallIds={card.changedWallIds} inks={{}} outline={card.changedWallIds} whole height={190} />
    </article>
  );
}
