// A new set on a wall: "New set on Geo: 12 climbs, V0 to V7", the wall drawn.
import type { NewSetCard as NewSetCardData } from '@vekt/shared';
import { WallDrawing } from '../WallDrawing';
import { Avatar, Header, age, card as cardClass, gymName, title, type CardProps } from './parts';

export function newSetLine(card: NewSetCardData): string {
  const climbs = `${card.climbs} ${card.climbs === 1 ? 'climb' : 'climbs'}`;
  const range = card.low && card.high ? (card.low === card.high ? card.low : `${card.low} to ${card.high}`) : (card.low ?? card.high);
  return `New set on ${card.wallName}: ${climbs}${range ? `, ${range}` : ''}`;
}

export function NewSetCard({ card, now }: CardProps<NewSetCardData>) {
  const gym = gymName(card.gym);
  return (
    <article data-feed-card="newSet" className={cardClass}>
      <Header avatar={<Avatar name={gym} you={false} />} name={gym} meta={age(card.at, now)} />
      <h3 className={`${title} pb-3`}>{newSetLine(card)}</h3>
      <WallDrawing gym={card.gym} wallIds={card.wallIds} inks={{}} outline={card.wallIds} />
    </article>
  );
}
