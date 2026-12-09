// The Gym overview's two charts, as Plastic draws them: climbs per grade with each bar split by hold colour, and climbs
// per colour. Both are plain boxes sized in pixels, so they render the same on the server and need no chart library.
import { gradeLabelOf, type WallKind } from '@vekt/shared';
import type { Count, GradeBar, Paint } from './stats';

const ROOM = 120; // the tallest bar, in pixels
const FRAME = 52; // the count above a bar and the label under it
const STAGGER = 14; // on a phone, the second line the colour names alternate onto

const fill = (p: Paint): string | undefined => (p.hex == null ? undefined : p.hex2 ? `linear-gradient(135deg, ${p.hex} 50%, ${p.hex2} 50%)` : p.hex);
/** A grade short enough to sit under a bar: "V4", and a route without its "5." ("10a", "In"). */
const short = (grade: number | null, kind: WallKind) => {
  const label = gradeLabelOf(grade, kind);
  return kind === 'rope' ? label.replace(/^5\./, '').replace('Intro', 'In') : label;
};
const px = (n: number, max: number) => (n === 0 ? 0 : Math.max(4, Math.round((n / max) * ROOM)));

/** A block of one colour. The hairline keeps black and white holds apart from the page in both themes. */
function Block({ paint, height, title }: { paint: Paint; height: number; title: string }) {
  return (
    <div
      title={title}
      data-colour={paint.key}
      className={`w-full shrink-0 border border-hair-strong ${paint.hex == null ? 'bg-tile' : ''}`}
      style={{ height: `${height}px`, background: fill(paint) }}
    />
  );
}

export function GradeChart({ bars, kind }: { bars: GradeBar[]; kind: WallKind }) {
  const max = Math.max(1, ...bars.map((b) => b.total));
  const said = bars.filter((b) => b.total > 0).map((b) => `${gradeLabelOf(b.grade, kind)} ${b.total}`).join(', ');
  return (
    <div className="overflow-x-auto">
      <div className="flex items-end gap-1" style={{ height: `${ROOM + FRAME}px` }} role="img" aria-label={`Climbs per grade, split by hold colour: ${said}`}>
        {bars.map((b) => (
          <div key={b.grade ?? 'none'} className={`flex h-full flex-1 flex-col items-center justify-end gap-1 ${kind === 'rope' ? 'min-w-6' : 'min-w-4'}`}>
            <span className="text-[12px] font-semibold tabular-nums">{b.total || ''}</span>
            {/* The gym's first colour sits at the bottom of the bar, as in Plastic's chart. */}
            {/* One hairline round the whole bar, not each colour: a single climb is under 3 px tall and must stay its colour. */}
            <div className={`flex w-full flex-col-reverse ${b.total ? 'border border-hair-strong' : ''}`} style={{ height: `${px(b.total, max)}px` }}>
              {b.parts.map((p) => (
                <div key={p.paint.key} data-colour={p.paint.key} title={`${gradeLabelOf(b.grade, kind)} ${p.paint.name}: ${p.count}`} className={`w-full ${p.paint.hex == null ? 'bg-tile' : ''}`} style={{ flexGrow: p.count, flexBasis: 0, background: fill(p.paint) }} />
              ))}
            </div>
            <div className="h-px w-full bg-hair-strong" />
            <span className="whitespace-nowrap text-[11px] text-fg-muted">{short(b.grade, kind)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ColourChart({ colours }: { colours: Count[] }) {
  const max = Math.max(1, ...colours.map((c) => c.count));
  return (
    <div>
      <ul className="flex items-end gap-1 sm:gap-2" style={{ height: `${ROOM + FRAME + STAGGER}px` }} aria-label="Climbs per hold colour">
        {colours.map((c, i) => (
          <li key={c.paint.key} className="flex h-full min-w-0 max-w-20 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[12px] font-semibold tabular-nums">{c.count}</span>
            <Block paint={c.paint} height={px(c.count, max)} title={`${c.paint.name}: ${c.count}`} />
            <div className="h-px w-full bg-hair-strong" />
            {/* Every colour fits the width, so none hides off the side on a phone. Names are written in full: on a phone every
                other one drops a line, so a long name like Orange can run past its bar without meeting its neighbours'. */}
            <span className={`whitespace-nowrap text-center text-[10px] text-fg-muted sm:text-[11px] ${i % 2 ? 'max-sm:pt-3.5' : 'max-sm:pb-3.5'}`}>{c.paint.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
