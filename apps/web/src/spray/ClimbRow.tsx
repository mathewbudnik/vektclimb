// One climb as a plain row (the gym's spray pages and the wall page): name, setter, likes, sends, comments and date, the grade
// large on the right. One link to the problem. Router-free.
import { gradeLabelOf, type SprayProblemCard } from '@vekt/shared';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { BenchmarkBadge } from './BenchmarkBadge';
import { anon, cardName, dateLine, draft, goneLine, hidden } from './browseCopy';
import { sentLine } from './socialCopy';

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';

/** An icon and its number; the word is for screen readers. */
function Count({ icon, n, word, on = false }: { icon: RemixName; n: number; word: string; on?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 ${on ? 'text-yours' : ''}`}>
      <RemixIcon name={icon} className="size-3.5" />
      {n} <span className="sr-only">{word}</span>
    </span>
  );
}

export function ClimbRow({ card, href, go }: { card: SprayProblemCard; href: string; go: (href: string) => void }) {
  const notes = [card.status === 'draft' ? draft : card.hidden ? hidden : null, card.gone > 0 ? goneLine(card.gone) : null].filter(Boolean);
  return (
    <li className="border-b border-hair">
      <a
        href={href}
        data-problem-card={card.id}
        aria-label={cardName(card)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          go(href);
        }}
        className={`vekt-press flex min-h-[78px] items-center gap-3 px-4 py-3 leading-tight ${RING}`}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[16px] font-semibold">{card.name}</span>
            {card.benchmark && <BenchmarkBadge size="sm" />}
          </span>
          <span className="truncate text-[13px] text-fg-muted">{card.setter?.name ?? anon}</span>
          <span data-card-counts className="flex items-center gap-2 text-[13px] text-fg-muted tabular-nums">
            <Count icon="heart" n={card.likes} word="likes" on={card.liked} />
            <span data-sent={card.sent ? '' : undefined} className="inline-flex">
              <Count icon="check" n={card.sends} word="sends" on={card.sent} />
              {card.sent && <span className="sr-only">{sentLine('send')}</span>}
            </span>
            <Count icon="chat" n={card.comments ?? 0} word="comments" />
            <span>· {dateLine(card.publishedAt ?? card.updatedAt, Date.now())}</span>
          </span>
          {notes.map((n) => (
            <span key={n} className="text-[13px] text-fg-muted">{n}</span>
          ))}
        </span>
        <span className="shrink-0 text-[22px] font-semibold tabular-nums">{gradeLabelOf(card.grade, 'boulder')}</span>
      </a>
    </li>
  );
}
