// Your week, after the weekly close: sessions, pieces held, hold XP, and your Division move. Only you see it.
import type { WeekCard as WeekCardData } from '@vekt/shared';
import { Avatar, Header, Stats, card as cardClass, title, type CardProps } from './parts';

/** "24 Nov" for a YYYY-MM-DD gym day. */
const short = (day: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(Date.parse(`${day}T12:00:00Z`));

export function divisionLine(d: WeekCardData['division']): string | null {
  if (!d) return null;
  if (d.result === 'up') return `Moved up to ${d.floor}.`;
  if (d.result === 'down') return `Moved down to ${d.floor}.`;
  return `Stayed in ${d.floor}.`;
}

export function WeekCard({ card, meName }: CardProps<WeekCardData> & { meName: string }) {
  const division = divisionLine(card.division);
  return (
    <article data-feed-card="week" className={cardClass}>
      <Header avatar={<Avatar name={meName} you />} name="You" meta={`Week of ${short(card.weekStart)}`} />
      <h3 className={title}>Your week</h3>
      {division && <p className="px-4 pt-1 text-[15px]">{division}</p>}
      <Stats items={[['Sessions', card.sessions], ['Pieces held', card.piecesHeld], ['Hold XP', card.holdXp]]} />
    </article>
  );
}
