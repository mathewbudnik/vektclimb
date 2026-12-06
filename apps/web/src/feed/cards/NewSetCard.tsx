// A new set on a wall: "New set on Geo: 12 climbs, V0 to V7", the wall drawn.
import type { NewSetCard as NewSetCardData } from '@vekt/shared';
import { WallDrawing } from '../WallDrawing';
import { age, card as cardClass, gymName, quiet, type CardProps } from './parts';

export function newSetLine(card: NewSetCardData): string {
  const climbs = `${card.climbs} ${card.climbs === 1 ? 'climb' : 'climbs'}`;
  const range = card.low && card.high ? (card.low === card.high ? card.low : `${card.low} to ${card.high}`) : (card.low ?? card.high);
  return `New set on ${card.wallName}: ${climbs}${range ? `, ${range}` : ''}`;
}

export function NewSetCard({ card, now }: CardProps<NewSetCardData>) {
  return (
    <article data-feed-card="newSet" className={cardClass}>
      <div className="flex flex-col gap-0.5">
        <p className={quiet}>
          {gymName(card.gym)}, {age(card.at, now)}
        </p>
        <p className="text-[17px] font-bold">{newSetLine(card)}</p>
      </div>
      <WallDrawing gym={card.gym} wallIds={card.wallIds} inks={{}} outline={card.wallIds} />
    </article>
  );
}
