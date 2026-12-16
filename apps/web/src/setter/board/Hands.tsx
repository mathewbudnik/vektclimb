// Everyone's hand, one line per stretch: the wall, then each climb as its grade mark; a tick is a full stretch. Staff who
// hold nothing are left out. No warning marks (owner 2026-12-15: warnings are not displayed on the board).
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
                    {s.full && <span role="img" aria-label="Full">✓</span>}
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
