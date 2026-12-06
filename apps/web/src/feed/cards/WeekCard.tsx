// Your week, after the weekly close: sessions, pieces held, hold XP, and your Division move. Only you see it.
import type { WeekCard as WeekCardData } from '@vekt/shared';
import { Stats, card as cardClass, quiet, type CardProps } from './parts';

/** "24 Nov" for a YYYY-MM-DD gym day. */
const short = (day: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(Date.parse(`${day}T12:00:00Z`));

export function divisionLine(d: WeekCardData['division']): string | null {
  if (!d) return null;
  if (d.result === 'up') return `Moved up to ${d.floor}.`;
  if (d.result === 'down') return `Moved down to ${d.floor}.`;
  return `Stayed in ${d.floor}.`;
}

export function WeekCard({ card }: CardProps<WeekCardData>) {
  const division = divisionLine(card.division);
  return (
    <article data-feed-card="week" className={cardClass}>
      <div className="flex flex-col gap-0.5">
        <p className={quiet}>Week of {short(card.weekStart)}</p>
        <p className="text-[17px] font-bold">Your week</p>
      </div>
      <Stats items={[['Sessions', card.sessions], ['Pieces held', card.piecesHeld], ['Hold XP', card.holdXp]]} />
      {division && <p className="text-[14px]">{division}</p>}
    </article>
  );
}
