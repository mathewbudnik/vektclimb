// Everyone's hand, one line per stretch: the wall, then each climb as its colour circle with the grade inside; a tick is a
// full stretch with nothing wrong in it. Staff who hold nothing are left out.
import { GradeDot } from '../Swatch';
import type { Hand } from './board';

/** `ropeWalls`: the names of the day's rope walls, whose grades read as routes. */
export function Hands({ hands, me, ropeWalls }: { hands: Hand[]; me: string; ropeWalls?: Set<string> }) {
  const holding = hands.filter((h) => h.stretches.length > 0);
  return (
    <section aria-label="Hands" className="px-4 py-4 lg:px-0">
      <h2 className="mb-2 text-[17px] font-semibold">Hands</h2>
      {holding.length === 0 ? (
        <p className="text-[15px] text-fg-muted">Nobody has picked yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {holding.map((h) =>
            h.stretches.map((s, i) => (
              <li key={`${h.staffId}|${s.wallName}|${s.n}`} className="flex gap-2 text-[15px]">
                <span className="w-20 shrink-0 truncate font-semibold">
                  {i === 0 ? (h.staffId === me ? 'You' : h.name) : <span className="sr-only">{h.staffId === me ? 'You' : h.name}</span>}
                </span>
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{s.wallName}</span>
                  <span className="flex items-center gap-1">
                    {s.dots.length === 0 && <span className="text-fg-muted">empty</span>}
                    {s.dots.map((d, k) => (
                      <GradeDot key={k} color={d.color} grade={d.grade} kind={ropeWalls?.has(s.wallName) ? 'rope' : 'boulder'} size="xs" />
                    ))}
                    {s.full && !s.warned && <span role="img" aria-label="Full, no warnings">✓</span>}
                    {s.warned && <span className="font-semibold text-ink-vermilion-text" role="img" aria-label="Has a warning">!</span>}
                    {!s.warned && s.noted && <span className="font-semibold text-fg-muted" role="img" aria-label="Same grade next door">!</span>}
                  </span>
                </span>
              </li>
            )),
          )}
        </ul>
      )}
    </section>
  );
}
