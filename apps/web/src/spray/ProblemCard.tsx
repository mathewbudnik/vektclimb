// One problem in the list: the cut-out, then the name, the grade and foot rule, who set it and when. One link to the problem.
import { footRuleLabel, gradeLabelOf, type FootRuleKey, type PhotoSize, type Pt, type SprayProblemCard } from '@vekt/shared';
import { useRef } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { BenchmarkBadge } from './BenchmarkBadge';
import { anon, cardName, dateLine, draft, goneLine, hidden } from './browseCopy';
import { sendsLine, sentLine } from './socialCopy';
import { ProblemThumb } from './ProblemThumb';
import { useNear } from './useNear';

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';

/** A second cue beside the grade text: V0 green through to V17 violet. `V?` is plain grey. */
const stripe = (grade: number | null): string => (grade === null ? 'var(--hair-strong)' : `hsl(${Math.round(140 + (grade / 17) * 150)} 55% 45%)`);

export function ProblemCard({
  card,
  href,
  holds,
  photo,
  url,
  go,
  view,
}: {
  card: SprayProblemCard;
  href: string;
  holds: Map<string, Pt[]>;
  photo: PhotoSize;
  url: string | null;
  go: (href: string) => void;
  view: 'all' | 'mine';
}) {
  const row = useRef<HTMLLIElement>(null);
  const near = useNear(row);
  const note = card.status === 'draft' && view === 'mine' ? draft : card.hidden ? hidden : null;
  return (
    <li ref={row} className="border-t border-hair first:border-t-0">
      <a
        href={href}
        data-problem-card={card.id}
        aria-label={cardName(card)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          go(href);
        }}
        className={`vekt-press flex min-h-24 items-center gap-3 px-4 py-3 ${RING}`}
      >
        <ProblemThumb card={card} holds={holds} photo={photo} url={near ? url : null} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[16px] font-medium">{card.name}</span>
          <span className="flex items-center gap-2 text-[15px]">
            <span data-stripe aria-hidden="true" className="h-4 w-1 shrink-0 rounded-full" style={{ background: stripe(card.grade) }} />
            <span className="truncate">
              {gradeLabelOf(card.grade, 'boulder')} · {footRuleLabel(card.footRule.key as FootRuleKey, card.footRule.text)}
            </span>
            {card.benchmark && <BenchmarkBadge size="sm" />}
          </span>
          <span className="truncate text-[13px] text-fg-muted">
            Set by {card.setter?.name ?? anon} · {dateLine(card.publishedAt ?? card.updatedAt, Date.now())}
          </span>
          <span data-card-counts className="flex items-center gap-1.5 text-[13px] text-fg-muted tabular-nums">
            {card.sent && (
              <span data-sent className="inline-flex items-center text-yours">
                <RemixIcon name="check" className="size-4" />
                <span className="sr-only">{sentLine('send')}</span>
              </span>
            )}
            <span>{sendsLine(card.sends, card.likes)}</span>
          </span>
          {note && <span className="text-[13px] text-fg-muted">{note}</span>}
          {card.gone > 0 && <span className="text-[13px] text-fg-muted">{goneLine(card.gone)}</span>}
        </span>
      </a>
    </li>
  );
}
