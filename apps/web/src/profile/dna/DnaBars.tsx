// The DNA unravelled (spec section 5, Blender unr.py's end state): one bar per skill, grouped by strand, against a
// V-grade axis. The solid bar is the level, the thin bar the best send. Links are lines between the two bars they join.
// Tapping a bar says its level, best send and next step. Every row is a button, so this is also the plain list.
import type { Dna, DnaSkill, StyleId } from '@vekt/shared';
import { DNA_COLORS, STRANDS, STRAND_TITLE, axisTop, drawnLinks, skillDetail, skillName, skillWithGrade, strandCords } from './model';

const ROW = 36;
const GROUP_GAP = 14;
const LABEL_W = 104;
const VALUE_W = 44;

type Props = { dna: Dna; theme: 'light' | 'dark'; selected: StyleId | null; onSelect: (id: StyleId | null) => void };

export function DnaBars({ dna, theme, selected, onSelect }: Props) {
  const top = axisTop(dna);
  const grades = Array.from({ length: top + 1 }, (_, g) => g);
  const x = (g: number) => `${((g + 1) / (top + 1)) * 100}%`;
  const ink = DNA_COLORS[theme];

  const rows: { skill: DnaSkill; strand: number; y: number }[] = [];
  STRANDS.forEach((strand, s) => {
    strandCords(dna, strand).forEach((skill, k) => rows.push({ skill, strand: s, y: s * (6 * ROW + GROUP_GAP) + k * ROW }));
  });
  const height = 3 * 6 * ROW + 2 * GROUP_GAP;
  const rowOf = (id: StyleId) => rows.find((r) => r.skill.id === id)!;

  return (
    <div data-dna-bars className="flex flex-col gap-2">
      <div className="flex text-[13px] text-fg-muted tabular-nums" aria-hidden>
        <span style={{ width: LABEL_W }} />
        <span className="relative h-4 flex-1">
          {grades.map((g) => (
            <span key={g} className="absolute -translate-x-full pr-0.5" style={{ left: x(g) }}>
              V{g}
            </span>
          ))}
        </span>
        <span style={{ width: VALUE_W }} />
      </div>
      <div className="relative" style={{ height }}>
        {/* Grade lines and link lines sit behind the rows, in the chart column only. */}
        <svg
          aria-hidden
          className="pointer-events-none absolute top-0 h-full overflow-visible"
          style={{ left: LABEL_W, width: `calc(100% - ${LABEL_W + VALUE_W}px)` }}
        >
          {grades.map((g) => (
            <line key={g} x1={x(g)} x2={x(g)} y1={0} y2={height} stroke="currentColor" className="text-hair-strong" strokeWidth={1} />
          ))}
          {drawnLinks(dna.links).map((l, i) => {
            const a = rowOf(l.a);
            const b = rowOf(l.b);
            return (
              <g key={`${l.a}|${l.b}`} data-dna-link>
                <line
                  x1={x(l.grade)}
                  x2={x(l.grade)}
                  y1={a.y + ROW / 2}
                  y2={b.y + ROW / 2}
                  stroke={i === 0 ? '#E5D849' : 'currentColor'}
                  className="text-fg-muted"
                  strokeOpacity={i === 0 ? 1 : 0.45}
                  strokeWidth={i === 0 ? 2.5 : 1.5}
                />
                <circle cx={x(l.grade)} cy={a.y + ROW / 2} r={3} fill={ink.lit[a.strand]} />
                <circle cx={x(l.grade)} cy={b.y + ROW / 2} r={3} fill={ink.lit[b.strand]} />
              </g>
            );
          })}
        </svg>
        {rows.map(({ skill, strand, y }) => {
          const on = selected === skill.id;
          const empty = skill.sends === 0;
          const value = skill.level != null ? `V${skill.level}` : empty ? '–' : 'New';
          return (
            <button
              key={skill.id}
              type="button"
              data-dna-bar={skill.id}
              aria-pressed={on}
              aria-label={`${STRAND_TITLE[STRANDS[strand]!]}, ${skillName(skill.id)}: ${skill.level != null ? `V${skill.level}` : empty ? 'no sends' : 'no level yet'}. ${skillDetail(skill)}`}
              onClick={() => onSelect(on ? null : skill.id)}
              className={`absolute inset-x-0 flex items-center rounded-sm text-left ${on ? 'bg-tile' : ''}`}
              style={{ top: y, height: ROW }}
            >
              <span className={`shrink-0 truncate pl-1 text-[15px] ${empty ? 'text-fg-muted' : 'font-semibold'}`} style={{ width: LABEL_W }}>
                {skillName(skill.id)}
              </span>
              <span className="relative h-full flex-1">
                {skill.level != null && (
                  <span
                    className="absolute top-1/2 h-3 -translate-y-1/2 rounded-[2px]"
                    style={{ left: 0, width: x(skill.level), background: ink.lit[strand] }}
                  />
                )}
                {skill.tip != null && (skill.level == null || skill.tip > skill.level) && (
                  <span
                    className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-[2px]"
                    style={{
                      left: skill.level != null ? x(skill.level) : 0,
                      width: `calc(${x(skill.tip)} - ${skill.level != null ? x(skill.level) : '0%'})`,
                      background: ink.lit[strand],
                      opacity: 0.75,
                    }}
                  />
                )}
                {empty && <span className="absolute top-1/2 left-0 h-1.5 w-1.5 -translate-y-1/2 rounded-full" style={{ background: ink.pale[strand] }} />}
              </span>
              <span
                className={`shrink-0 text-right text-[15px] font-semibold tabular-nums ${empty || skill.level == null ? 'text-fg-muted' : ''}`}
                style={{ width: VALUE_W, color: skill.level != null ? ink.lit[strand] : undefined }}
              >
                {value}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The card under the DNA: the tapped skill's next step, or the strongest pair. */
export function DnaCard({ dna, selected, hint }: { dna: Dna; selected: StyleId | null; hint: string }) {
  const skill = selected ? dna.skills.find((s) => s.id === selected) : undefined;
  if (selected) {
    const s = skill ?? { id: selected, strand: 'terrain' as const, level: null, tip: null, sends: 0, next: null };
    return (
      <div data-dna-card className="rounded-md border border-hair-strong px-4 py-3" aria-live="polite">
        <p className="text-[17px] font-semibold">{skillWithGrade(s)}</p>
        <p className="text-[15px] leading-[1.4] text-fg-muted">{skillDetail(s)}</p>
      </div>
    );
  }
  const strongest = dna.links[0];
  return (
    <div data-dna-card className="rounded-md border border-hair-strong px-4 py-3">
      {strongest && (
        <p className="text-[15px] leading-[1.4]">
          Strongest pair: {skillName(strongest.a)} + {skillName(strongest.b)}, V{strongest.grade}
        </p>
      )}
      <p className="text-[15px] leading-[1.4] text-fg-muted">{hint}</p>
    </div>
  );
}
