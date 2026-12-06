// Climbed together: two or more climbers whose sessions overlapped share one card, each one's pieces in their ink.
import type { TogetherCard as TogetherCardData } from '@vekt/shared';
import { Reactions } from '../Reactions';
import { WallDrawing } from '../WallDrawing';
import { age, card as cardClass, gymName, inkOf, list, num, quiet, type CardProps } from './parts';

const SHOWN_NAMES = 3;

/** "Sam, Ana and you", or with many "Sam, Ana, Kai +4". You always come last. */
export function togetherNames(names: string[], you: boolean): string {
  const all = you ? [...names, 'you'] : names;
  if (all.length <= SHOWN_NAMES) return list(all);
  return `${all.slice(0, SHOWN_NAMES).join(', ')} +${all.length - SHOWN_NAMES}`;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function TogetherCard({ card, view, now, meId }: CardProps<TogetherCardData> & { meId: string | null }) {
  const isYou = (userId: string) => userId === meId;
  const youThere = card.people.some((p) => isYou(p.person.userId));
  const others = card.people.filter((p) => !isYou(p.person.userId));
  const rows = [...others, ...card.people.filter((p) => isYou(p.person.userId))];
  const inks: Record<string, string> = {};
  for (const p of card.people) for (const w of p.piecesTaken) inks[w] = inkOf(p.person, isYou(p.person.userId));
  const taken = Object.keys(inks);

  return (
    <article data-feed-card="together" className={cardClass}>
      <div className="flex items-center gap-2.5">
        <span className="flex shrink-0 -space-x-2" aria-hidden="true">
          {rows.slice(0, SHOWN_NAMES).map((p) => (
            <span key={p.person.userId} className="size-9 rounded-full border-2 border-tile" style={{ background: inkOf(p.person, isYou(p.person.userId)) }} />
          ))}
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[15px] font-bold">{togetherNames(others.map((p) => p.person.name), youThere)}</span>
          <span className={quiet}>
            {gymName(card.gym)}, {age(card.at, now)}
          </span>
        </div>
      </div>
      <WallDrawing gym={card.gym} wallIds={taken} inks={inks} whole={taken.length === 0} height={taken.length === 0 ? 120 : 150} />
      {card.pieceNames.length > 0 && (
        <p className="text-[15px] font-semibold">
          Took {list(card.pieceNames)} between {youThere ? 'you' : 'them'}
        </p>
      )}
      <dl className="flex flex-col divide-y divide-hair text-[14px]">
        {rows.map((p) => {
          const you = isYou(p.person.userId);
          return (
            <div key={p.person.userId} className="flex flex-col py-1.5">
              <div className="flex min-h-9 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: inkOf(p.person, you) }} aria-hidden="true" />
                <dt className="min-w-0 flex-1 truncate font-semibold">{you ? 'You' : p.person.name}</dt>
                <dd className={`${num} w-16 text-fg-muted`}>{plural(p.sends, 'send')}</dd>
                <dd className={`${num} w-10 font-bold`}>{p.hardest ?? '–'}</dd>
                <dd className={`${num} w-16 text-right text-fg-muted`}>{plural(p.piecesTaken.length, 'piece')}</dd>
              </div>
              {/* Reactions go to each climber's own session (spec, Cards). */}
              <dd className="pl-4.5">
                <Reactions sessionId={p.sessionId} name={you ? 'you' : p.person.name} tally={p.reactions} own={you} view={view} compact />
              </dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}
