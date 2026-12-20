// The phone wall page's climbs (owner 2026-12-20): under the wall, one card per climb laid out like its printed tag, in
// the order the climbs stand on the wall. Swipe along them and the climb in the middle grows on the wall; a tap on a
// climb brings its card in. A finished climb carries a check, on the wall and on its card ("Check on finished"), and
// hold colours stay full and solid either way. The page decides what opening and finishing a climb do.
import { useEffect, useRef, type ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import { RemixIcon } from '../../design/remixIcons';
import { Btn } from '../fields';
import { blackEdge, holdFill } from '../Swatch';

export type SwipeClimb = { id: string; grade: string; hex: string | null; hex2: string | null; date: string | null; initials: string | null; done: boolean; /** It has no grade or no colour yet, so it can't be finished in one tap. */ blank: boolean; /** "Orange V5", for a screen reader. */ name: string };

type Props = {
  climbs: SwipeClimb[];
  /** The climb in the middle. */
  at: string;
  onAt: (id: string) => void;
  /** A tap on the card in the middle. */
  onOpen?: (id: string) => void;
  /** The main button: finishes the climb, or opens it to be filled in while it is `blank`. */
  onComplete?: (id: string) => void;
  /** A tap on "Completed": the climb's statuses. */
  onStatus?: (id: string) => void;
  busy: boolean;
  /** Select mode (owner 2026-12-20, "A"): a tap picks or drops a climb instead, a picked card carries a pink ring and a
   *  pink check in place of the finished check, and `bar` (Tag, Strip, Edit, Delete) takes the main button's place. */
  picking?: ReadonlySet<string>;
  onPick?: (id: string) => void;
  bar?: ReactNode;
};

export function WallSwipe({ climbs, at, onAt, onOpen, onComplete, onStatus, busy, picking, onPick, bar }: Props) {
  const reduced = useReducedMotion() ?? false;
  const row = useRef<HTMLUListElement>(null);
  /** The climb the row is gliding to, or last came to rest on: a pick made here by scrolling doesn't scroll again. */
  const going = useRef<string | null>(null);
  const settled = useRef<string | null>(null);
  const timer = useRef(0);

  const order = climbs.map((c) => c.id).join();
  useEffect(() => {
    const el = row.current;
    const card = el?.querySelector<HTMLElement>(`[data-swipe-card="${at}"]`);
    if (!el || !card || settled.current === `${at}|${order}`) return;
    const first = settled.current === null;
    settled.current = `${at}|${order}`;
    going.current = at;
    el.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - el.clientWidth / 2, behavior: first || reduced ? 'instant' : 'smooth' });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => (going.current = null), first || reduced ? 80 : 600);
  }, [at, order, reduced]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onScroll = () => {
    const el = row.current;
    if (!el) return;
    const middle = el.scrollLeft + el.clientWidth / 2;
    let near: { id: string; off: number } | null = null;
    for (const card of el.querySelectorAll<HTMLElement>('[data-swipe-card]')) {
      const off = Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle);
      if (!near || off < near.off) near = { id: card.dataset.swipeCard!, off };
    }
    if (!near) return;
    if (going.current) {
      if (near.id === going.current) going.current = null;
      return;
    }
    if (near.id === at) return;
    settled.current = `${near.id}|${order}`;
    onAt(near.id);
  };
  const now = climbs.find((c) => c.id === at);

  return (
    <>
      <ul
        data-wall-swipe
        ref={row}
        onScroll={onScroll}
        // A finger on the row takes it over from a glide.
        onPointerDown={() => (going.current = null)}
        aria-label="Climbs, left to right"
        className="relative flex snap-x snap-mandatory gap-2.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ paddingInline: 'calc(50% - 66px)' }}
      >
        {climbs.map((c) => {
          const picked = picking?.has(c.id) ?? false;
          return (
          <li key={c.id} data-swipe-card={c.id} className={`shrink-0 snap-center transition-transform duration-200 motion-reduce:transition-none ${c.id === at ? '' : 'scale-[0.92]'}`}>
            <button
              type="button"
              aria-current={c.id === at || undefined}
              aria-pressed={picking ? picked : undefined}
              aria-label={picking ? c.name : `${c.name}, ${c.done ? 'complete' : 'not complete'}`}
              onClick={() => (picking ? onPick?.(c.id) : c.id === at ? onOpen?.(c.id) : onAt(c.id))}
              className={`relative flex h-[188px] [@media(max-height:700px)]:h-[136px] w-[132px] flex-col overflow-hidden rounded-[14px] bg-tile px-3 pt-3 text-left`}
            >
              <span className="text-[13px] leading-[18px] text-fg-muted">
                {c.date}
                <br />
                {c.initials}
              </span>
              {picking ? (
                <span
                  data-picked={picked || undefined}
                  className={`absolute top-3 right-3 grid size-5 place-items-center rounded-full ${picked ? 'bg-[var(--setter-accent)] text-[#121214]' : 'border-2 border-white/30'}`}
                >
                  {picked && <RemixIcon name="check" className="size-[15px]" />}
                </span>
              ) : c.done && (
                <span data-done className="absolute top-3 right-3 grid size-5 place-items-center rounded-full bg-white text-[#121214]">
                  <RemixIcon name="check" className="size-[15px]" />
                </span>
              )}
              {/* The printed tag's grade (data/cards.css): Arial Bold, big and low, over a thin bar of the hold colour. */}
              <span className={`mt-auto pb-3 leading-none font-bold tracking-[-1px] ${c.grade.length > 4 ? 'text-[32px]' : 'text-[46px]'}`} style={{ fontFamily: 'Arial, Arimo, Helvetica, sans-serif' }}>
                {c.grade}
              </span>
              <span aria-hidden="true" className="-mx-3 block h-[7px] shrink-0" style={c.hex ? { background: holdFill({ hex: c.hex, hex2: c.hex2 }), boxShadow: blackEdge(c.hex) } : undefined} />
              {/* Over the colour bar too, so the ring runs all the way round. */}
              {picked && <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[14px] ring-[3px] ring-inset ring-[color:var(--setter-accent)]" />}
            </button>
          </li>
          );
        })}
      </ul>
      {picking ? (
        <div className="sticky bottom-0 bg-bg px-4 pt-3 pb-4">{bar}</div>
      ) : now && (now.done ? onStatus : onComplete) && (
        // Beside the row, not in a box with it, so it can stick to the foot of a screen too short for the row.
        <div className="sticky bottom-0 bg-bg px-4 pt-3 pb-4">
          <Btn kind={now.done ? undefined : 'fill'} className="w-full" disabled={busy} onClick={() => (now.done ? onStatus : onComplete)?.(now.id)}>
            {now.done ? 'Completed' : now.blank ? 'Finish climb' : 'Mark complete'}
          </Btn>
        </div>
      )}
    </>
  );
}
