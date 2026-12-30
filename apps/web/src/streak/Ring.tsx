// A climbed day on the streak's calendar: a ring of the day's hold colors with the hardest grade inside.
import type { CalendarSend } from '@vekt/shared';
import { gradeText, PLAIN, ringParts } from './view';

const SIZE = 37;
const WIDTH = 4.5;
const R = (SIZE - WIDTH) / 2;
const ROUND = 2 * Math.PI * R;
const GAP = 3;

/** Drawn as one picture, grade and all, so on a narrow phone it only gets smaller. */
export function Ring({ sends }: { sends: readonly CalendarSend[] }) {
  const parts = sends.length ? ringParts(sends) : [{ color: PLAIN, n: 1 }];
  const all = parts.reduce((n, p) => n + p.n, 0);
  const gap = parts.length > 1 ? GAP : 0;
  const grade = sends[0] && gradeText(sends[0]);
  let from = 0;
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden className="size-[min(37px,10vw)]">
      <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
        {parts.map((p, i) => {
          const part = (p.n / all) * ROUND;
          const start = from + gap / 2;
          from += part;
          // One send among very many still shows as a sliver.
          return <circle key={i} cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={p.color} strokeWidth={WIDTH} strokeDasharray={gap ? `${Math.max(part - gap, 1.5)} ${ROUND}` : undefined} strokeDashoffset={-start} />;
        })}
      </g>
      {grade && (
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fill="currentColor" fontSize={Math.min(13, 45 / grade.length)} fontWeight={600}>
          {grade}
        </text>
      )}
    </svg>
  );
}
