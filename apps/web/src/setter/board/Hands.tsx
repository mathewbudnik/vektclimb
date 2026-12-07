// Everyone's hand, one line per stretch: "You  Geo 21: 2·3·6 ✓" is a full stretch with nothing wrong in it. Staff who
// hold nothing are left out.
import type { Hand } from './board';

const gradesOf = (grades: (number | null)[]) => (grades.length ? grades.map((g) => g ?? '?').join('·') : 'empty');

export function Hands({ hands, me }: { hands: Hand[]; me: string }) {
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
                <span className="tabular-nums">
                  {s.wallName}:{' '}
                  <span className="whitespace-nowrap">
                    {gradesOf(s.grades)}
                    {s.full && !s.warned && <span aria-label="Full, no warnings"> ✓</span>}
                    {s.warned && <span className="font-semibold text-ink-vermilion-text" role="img" aria-label="Has a warning"> !</span>}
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
