// Everyone's hand: "Zach 2·4·6·8 ✓" is a full stretch with nothing wrong in it. A setter with nothing yet shows a dash.
import type { Hand } from './board';

const gradesOf = (grades: (number | null)[]) => (grades.length ? grades.map((g) => g ?? '?').join('·') : '–');

export function Hands({ hands, me }: { hands: Hand[]; me: string }) {
  return (
    <section aria-label="Hands" className="px-4 py-4 lg:px-0">
      <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-fg-muted">Hands</h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 lg:flex-col">
        {hands.map((h) => (
          <li key={h.staffId} className="text-[15px]">
            <span className="font-semibold">{h.staffId === me ? 'You' : h.name}</span>{' '}
            {h.stretches.length === 0 ? (
              <span className="text-fg-muted">–</span>
            ) : (
              h.stretches.map((s, i) => (
                <span key={`${s.wallName}|${s.n}`} className="tabular-nums" title={`${s.wallName}, stretch ${s.n + 1}`}>
                  {i > 0 && <span className="text-fg-muted"> / </span>}
                  {gradesOf(s.grades)}
                  {s.full && !s.warned && <span aria-label="Full, no warnings"> ✓</span>}
                  {s.warned && <span className="font-bold text-ink-vermilion-text" aria-label="Has a warning"> !</span>}
                </span>
              ))
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
