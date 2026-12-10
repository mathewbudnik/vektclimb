// The grade as the setter set it, what the crowd says once enough climbers have voted, the spread (to a voter) and the grade history.
import { SPRAY_HISTORY_SHOWN, gradeLabelOf, type SprayCrowd, type SpraySocial } from '@vekt/shared';
import { crowdLine, historyHeading, historyRow, setAs } from './socialCopy';

export function CrowdGrade({ grade, crowd, history, voted }: { grade: number | null; crowd: SprayCrowd; history: SpraySocial['history']; voted: number | null }) {
  const line = crowdLine(crowd, voted !== null);
  const shown = history.slice(0, SPRAY_HISTORY_SHOWN);
  return (
    <section data-crowd aria-label="Grade" className="flex flex-col gap-1 px-4 pt-4 text-[15px] leading-[1.4]">
      <p>{setAs(grade)}</p>
      {line && <p>{line}</p>}
      {voted !== null && <p className="text-fg-muted">You voted {gradeLabelOf(voted, 'boulder')}</p>}
      {crowd.spread && (
        <ul data-spread className="flex flex-col text-fg-muted tabular-nums">
          {crowd.spread.map((s) => (
            <li key={s.grade}>
              {gradeLabelOf(s.grade, 'boulder')} · {s.n}
            </li>
          ))}
        </ul>
      )}
      {shown.length > 0 && (
        <>
          <h3 className="pt-2 text-[15px] font-semibold">{historyHeading}</h3>
          <ul data-grade-history className="flex flex-col text-fg-muted">
            {shown.map((h, i) => (
              <li key={`${h.at}-${i}`}>{historyRow(h, i === shown.length - 1 && history.length <= SPRAY_HISTORY_SHOWN)}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
