// A milestone: a first grade, a level, a promotion. One tap to congratulate (a RESPECT reaction), then the count.
import { useQueryClient } from '@tanstack/react-query';
import type { MilestoneCard as MilestoneCardData } from '@vekt/shared';
import { useState } from 'react';
import { reactFeed } from '../api';
import { feedKey } from '../useFeed';
import { Avatar, Header, PersonAvatarLink, PersonName, age, card as cardClass, num, patchCard, pill, quiet, title, type CardProps } from './parts';

export function milestoneTitle(card: MilestoneCardData, you: boolean): string {
  const name = you ? 'You' : card.person.name;
  if (card.kind === 'grade') return `${name} sent ${you ? 'your' : 'their'} first ${card.value}`;
  if (card.kind === 'level') return `${name} reached level ${card.value}`;
  return `${name} moved up to ${card.value}`;
}

const countLine = (n: number) => (n === 1 ? '1 climber congratulated' : `${n} climbers congratulated`);

export function MilestoneCard({ card, view, now, meId, go }: CardProps<MilestoneCardData> & { meId: string | null; go?: (href: string) => void }) {
  const qc = useQueryClient();
  const [error, setError] = useState(false);
  const you = card.person.userId === meId;

  async function toggle() {
    setError(false);
    const key = feedKey(view);
    const before = qc.getQueryData(key);
    patchCard(qc, view, card.id, (c) => (c.type === 'milestone' ? { ...c, mine: !c.mine, congrats: Math.max(0, c.congrats + (c.mine ? -1 : 1)) } : c));
    try {
      await reactFeed({ targetType: 'milestone', targetId: card.id, kind: 'RESPECT' });
    } catch {
      qc.setQueryData(key, before);
      setError(true);
    }
    void qc.invalidateQueries({ queryKey: key });
  }

  return (
    <article data-feed-card="milestone" className={`${cardClass} pb-3.5`}>
      <Header
        avatar={
          <PersonAvatarLink person={card.person} you={you} go={go}>
            <Avatar name={card.person.name} you={you} />
          </PersonAvatarLink>
        }
        name={<PersonName person={card.person} you={you} go={go} />}
        meta={age(card.at, now)}
      />
      <h3 className={title}>{milestoneTitle(card, you)}</h3>
      <p className={`${quiet} px-4 pt-1`}>{card.detail}</p>
      {(!you || card.congrats > 0) && (
        <div className="flex items-center gap-3 px-4 pt-3">
          {!you && (
            <button type="button" aria-pressed={card.mine} data-congratulate onClick={() => void toggle()} className={`${pill} ${card.mine ? 'text-yours' : 'text-fg'}`}>
              {card.mine ? 'Congratulated' : 'Congratulate'}
            </button>
          )}
          {card.congrats > 0 && <p className={`${quiet} ${num}`}>{countLine(card.congrats)}</p>}
        </div>
      )}
      {error && (
        <p role="alert" className="px-4 pt-2 text-[13px]">
          Could not congratulate. Try again.
        </p>
      )}
    </article>
  );
}
