// Climbed together: two or more climbers whose sessions overlapped share one card, each one's pieces in their ink.
// Each climber's row carries Respect for their own session.
import type { TogetherCard as TogetherCardData } from '@vekt/shared';
import { RespectButton, feedRespectCache } from '../Respect';
import { WallDrawing } from '../WallDrawing';
import { Avatar, Header, PersonAvatarLink, PersonName, age, card as cardClass, gymName, inkOf, list, num, quiet, title, type CardProps } from './parts';

const SHOWN_NAMES = 3;

/** "Sam, Ana and you", or with many "Sam, Ana, Kai +4". You always come last. */
export function togetherNames(names: string[], you: boolean): string {
  const all = you ? [...names, 'you'] : names;
  if (all.length <= SHOWN_NAMES) return list(all);
  return `${all.slice(0, SHOWN_NAMES).join(', ')} +${all.length - SHOWN_NAMES}`;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function TogetherCard({ card, view, now, meId, go }: CardProps<TogetherCardData> & { meId: string | null; go?: (href: string) => void }) {
  const isYou = (userId: string) => userId === meId;
  const youThere = card.people.some((p) => isYou(p.person.userId));
  const others = card.people.filter((p) => !isYou(p.person.userId));
  const rows = [...others, ...card.people.filter((p) => isYou(p.person.userId))];
  const inks: Record<string, string> = {};
  for (const p of card.people) for (const w of p.piecesTaken) inks[w] = inkOf(p.person, isYou(p.person.userId));
  const taken = Object.keys(inks);
  const cache = feedRespectCache(view);

  return (
    <article data-feed-card="together" className={cardClass}>
      <Header
        avatar={
          <span className="flex shrink-0 -space-x-3">
            {rows.slice(0, SHOWN_NAMES).map((p) => (
              <span key={p.person.userId} className="rounded-full ring-2 ring-bg">
                <Avatar name={p.person.name} you={isYou(p.person.userId)} />
              </span>
            ))}
          </span>
        }
        name={togetherNames(others.map((p) => p.person.name), youThere)}
        meta={`${gymName(card.gym)} · ${age(card.at, now)}`}
      />
      <h3 className={title}>{card.pieceNames.length > 0 ? `Took ${list(card.pieceNames)} between ${youThere ? 'you' : 'them'}` : 'Climbed together'}</h3>
      {taken.length > 0 && (
        <div className="pt-3">
          <WallDrawing gym={card.gym} wallIds={taken} inks={inks} />
        </div>
      )}
      <ul className="mt-2 flex flex-col">
        {rows.map((p) => {
          const you = isYou(p.person.userId);
          return (
            <li key={p.person.userId} className="flex min-h-14 items-center gap-3 border-t border-hair px-4 first:border-t-0">
              <PersonAvatarLink person={p.person} you={you} go={go}>
                <Avatar name={p.person.name} you={you} size={32} />
              </PersonAvatarLink>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold">
                  <PersonName person={p.person} you={you} go={go} />
                </span>
                <span className={`${quiet} ${num}`}>
                  {plural(p.sends, 'send')} · {p.hardest ?? '–'} · {plural(p.piecesTaken.length, 'piece')}
                </span>
              </div>
              {/* Respect goes to each climber's own session (spec, Cards). */}
              <RespectButton sessionId={p.sessionId} tally={p.reactions} own={you} name={you ? 'you' : p.person.name} cache={cache} />
            </li>
          );
        })}
      </ul>
    </article>
  );
}
