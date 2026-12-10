// "Your problems" on a wall page: the problems you set there, drafts included, each opening its page.
import { gradeLabelOf } from '@vekt/shared';
import { TEXT_BUTTON } from '../lists/styles';
import { useMyProblems } from './useProblems';

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const holds = (n: number) => (n === 1 ? '1 hold' : `${n} holds`);

export function MyProblems({ wallId, go }: { wallId: string; go: (href: string) => void }) {
  const q = useMyProblems(wallId);
  const items = q.data?.items;
  return (
    <section data-my-problems aria-labelledby="my-problems-h" className="flex flex-col pt-4">
      <h2 id="my-problems-h" className="px-4 pb-1 text-[17px] font-semibold">Your problems</h2>
      {q.isPending ? (
        <p className="px-4 py-2 text-[15px] text-fg-muted" aria-busy="true">Loading</p>
      ) : q.isError || !items ? (
        <div className="flex flex-col items-start gap-1 px-4">
          <p role="alert" className="text-[15px]">Couldn't load your problems.</p>
          <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
        </div>
      ) : items.length === 0 ? (
        <p className="px-4 py-2 text-[15px] text-fg-muted">Problems you set on this wall show here.</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((p) => {
            const href = `/spray/problem/${encodeURIComponent(p.id)}`;
            return (
              <li key={p.id} className="border-t border-hair first:border-t-0">
                <a
                  href={href}
                  data-problem-row={p.id}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    go(href);
                  }}
                  className={`vekt-press flex min-h-11 flex-col justify-center px-4 py-2 ${RING}`}
                >
                  <span className="text-[16px] font-medium">{p.name} · {gradeLabelOf(p.grade, 'boulder')}</span>
                  <span className="text-[13px] text-fg-muted">{p.hidden ? 'Hidden by the gym' : p.status === 'draft' ? 'Draft' : 'Published'} · {holds(p.holdCount)}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
