// A milestone: a first grade, a level, a promotion. One tap to congratulate (a RESPECT reaction), then the count.
import { useQueryClient } from '@tanstack/react-query';
import type { MilestoneCard as MilestoneCardData } from '@vekt/shared';
import { useState } from 'react';
import { reactFeed } from '../api';
import { feedKey } from '../useFeed';
import { age, card as cardClass, inkOf, num, patchCard, quiet, type CardProps } from './parts';

export function milestoneTitle(card: MilestoneCardData, you: boolean): string {
  const name = you ? 'You' : card.person.name;
  if (card.kind === 'grade') return `${name} sent ${you ? 'your' : 'their'} first ${card.value}`;
  if (card.kind === 'level') return `${name} reached level ${card.value}`;
  return `${name} moved up to ${card.value}`;
}

const countLine = (n: number) => (n === 1 ? '1 climber congratulated' : `${n} climbers congratulated`);

export function MilestoneCard({ card, view, now, meId }: CardProps<MilestoneCardData> & { meId: string | null }) {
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
    <article data-feed-card="milestone" className={`${cardClass} items-center text-center`}>
      <span className="flex size-14 items-center justify-center rounded-full" style={{ background: inkOf(card.person, you) }} aria-hidden="true">
        <span className={`${num} text-[18px] font-black text-white`}>{card.kind === 'promotion' ? '↑' : card.value}</span>
      </span>
      <div className="flex flex-col gap-0.5">
        <p className="text-[17px] font-bold">{milestoneTitle(card, you)}</p>
        <p className={quiet}>
          {card.detail} {age(card.at, now)}.
        </p>
      </div>
      {!you && (
        <button
          type="button"
          aria-pressed={card.mine}
          data-congratulate
          onClick={() => void toggle()}
          className={`vekt-press min-h-11 rounded-full border px-5 text-[14px] font-bold ${card.mine ? 'border-indigo bg-indigo/10 text-yours' : 'border-hair-strong'}`}
        >
          Congratulate
        </button>
      )}
      {card.congrats > 0 && <p className={`${num} text-[12px] text-fg-muted`}>{countLine(card.congrats)}</p>}
      {error && (
        <p role="alert" className="text-[14px] font-medium">
          Could not congratulate. Try again.
        </p>
      )}
    </article>
  );
}
