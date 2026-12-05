// Depth 3 NodeSheet, modelled on Strava's segment page with VEKT skill-system progression:
// Rank I/II/Mastered badge, 5 discrete send-segments, V0-V10+ grade pyramid,
// Goes with (linked styles), Your climbs, and Next milestone.
import type { StyleId } from '@vekt/shared/styles';
import { Link } from '@tanstack/react-router';
import { Icon } from '../../design/icons';
import { STYLE_BLURB } from './blurbs';
import {
  GRADE_FROM,
  GRADE_TO,
  HELIX_INDIGO,
  PILLAR_TITLE,
  PILLAR_UI_COLOR,
  SENDS_PER_LEVEL,
  gradeLabel,
  levelProgressInfo,
  linkedNodesFor,
  milestone,
  nodeLevel,
  nodeState,
  skillRank,
  type HelixMastery,
  type StyleNode,
} from './model';

const percent = (n: number | null) => (n == null ? 'None' : `${Math.round(n * 100)}%`);

function Stat({ label, value, icon }: { label: string; value: string; icon?: 'flash' }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <p className="flex items-center gap-1 text-[22px] leading-none font-bold tabular-nums">
        {icon && <Icon name={icon} className="size-5 shrink-0" />}
        {value}
      </p>
      <p className="text-[13px] text-fg-muted">{label}</p>
    </div>
  );
}

function Pyramid({ counts, color }: { counts: number[]; color: string }) {
  const max = Math.max(1, ...counts);
  return (
    <div
      data-pyramid
      className="grid grid-cols-11 items-end gap-1"
      role="img"
      aria-label={`Sends per grade, V${GRADE_FROM} to V${GRADE_TO}+`}
    >
      {counts.map((n, i) => {
        const grade = GRADE_FROM + i;
        return (
          <div key={grade} className="flex flex-col items-center gap-1">
            <span className="text-[11px] tabular-nums text-fg-muted">{n || ''}</span>
            <div
              className="w-full rounded-t-xs"
              style={{
                height: Math.max(3, Math.round((n / max) * 48)),
                background: n ? color : 'var(--hair)',
              }}
            />
            <span className="text-[10px] tabular-nums">{grade === GRADE_TO ? `${grade}+` : `V${grade}`}</span>
          </div>
        );
      })}
    </div>
  );
}

export function NodeSheet({
  mastery,
  node,
  onSelectNode,
  onClose,
}: {
  mastery: HelixMastery;
  node: StyleNode;
  onSelectNode: (node: StyleNode) => void;
  onClose: () => void;
}) {
  const st = nodeState(node);
  const lvl = nodeLevel(node);
  const rank = skillRank(node);
  const segs = levelProgressInfo(node).filled;
  const next = milestone(node);
  const linked = linkedNodesFor(mastery, node.id);
  const pyramidColor = st === 'mastered' ? HELIX_INDIGO : PILLAR_UI_COLOR[node.pillar];
  const empty = node.sends === 0;

  return (
    <section
      data-sheet
      aria-label={`${node.name} style details`}
      className="absolute inset-x-0 bottom-0 z-20 flex max-h-[72%] flex-col overflow-y-auto rounded-t-[16px] border-t border-hair-strong bg-tile shadow-[0_-8px_24px_rgba(20,20,20,0.12)]"
    >
      <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-hair-strong" aria-hidden="true" />
      <div className="flex flex-col gap-4 px-4 pt-3 pb-7 lg:mx-auto lg:w-full lg:max-w-[680px]">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 data-node-name className="text-[24px] leading-[1.1] font-bold">
                {node.name}
              </h3>
              {st === 'mastered' ? (
                <span
                  data-node-rank
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                  style={{ background: HELIX_INDIGO }}
                >
                  <Icon name="check" className="size-3.5" fill="#ffffff" fillOpacity={0.35} />
                  Mastered
                </span>
              ) : (
                <span
                  data-node-rank
                  className="rounded-full border border-hair-strong px-2 py-0.5 text-[11px] font-semibold text-fg-muted"
                >
                  {rank}
                </span>
              )}
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-[14px] text-fg-muted">
              <span className="size-2 rounded-full" style={{ background: PILLAR_UI_COLOR[node.pillar] }} aria-hidden="true" />
              <span>
                {PILLAR_TITLE[node.pillar]} · {lvl === 0 ? 'Locked' : `Level ${lvl}`}
              </span>
            </p>

            <p className="mt-1.5 text-[15px] leading-[1.4]">{STYLE_BLURB[node.id as StyleId]}</p>

            {/* 5 discrete send-segments toward next level */}
            {lvl > 0 && lvl < 10 && (
              <div className="mt-2.5 flex items-center gap-2">
                <div className="grid flex-1 grid-cols-5 gap-1" aria-label={`${segs} of ${SENDS_PER_LEVEL} segments filled toward Level ${lvl + 1}. ${next ?? ''}`}>
                  {Array.from({ length: SENDS_PER_LEVEL }, (_, i) => (
                    <span
                      key={i}
                      className="h-1.5 rounded-full"
                      style={{
                        background: i < segs ? HELIX_INDIGO : 'var(--hair)',
                      }}
                    />
                  ))}
                </div>
                <span className="text-[12px] text-fg-muted tabular-nums">
                  {segs}/{SENDS_PER_LEVEL}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close style sheet"
            className="vekt-press -mr-2 grid size-11 shrink-0 place-items-center text-fg"
          >
            <Icon name="close" className="size-4" />
          </button>
        </header>

        {!empty && (
        <div className="flex gap-3 border-y border-hair py-3">
          <Stat label="Total sends" value={String(node.sends)} />
          <Stat label="Flash rate" value={percent(node.flashRate)} icon={node.flashRate == null ? undefined : 'flash'} />
          <Stat label="Hardest" value={gradeLabel(node.hardest)} />
        </div>
        )}

        {empty ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-[15px] leading-[1.4] text-fg-muted">
              Not lit yet. Send a {node.name.toLowerCase()} climb and scout its style.
            </p>
            <Link to="/" className="vekt-press inline-flex min-h-11 items-center rounded-full bg-indigo px-5 text-[15px] font-semibold text-white">
              Find a climb
            </Link>
          </div>
        ) : (
          <>
            {node.pyramid.some((n) => n > 0) && (
              <div className="flex flex-col gap-2">
                <h4 className="text-[16px] font-semibold">Grade pyramid</h4>
                <Pyramid counts={node.pyramid} color={pyramidColor} />
              </div>
            )}

            {linked.length > 0 && (
              <div className="flex flex-col gap-2">
                <h4 className="text-[16px] font-semibold">Goes with</h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {linked.map(({ edgeId, node: other }) => {
                    const active = nodeState(other) !== 'locked';
                    return (
                      <button
                        key={edgeId}
                        type="button"
                        data-linked-style={other.id}
                        data-linked-active={active}
                        onClick={() => onSelectNode(other)}
                        className={`vekt-press flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left ${
                          active ? 'border-indigo/45 text-fg' : 'border-hair-strong text-fg'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5 text-[14px] font-semibold">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ background: active ? HELIX_INDIGO : 'var(--hair-strong)' }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{other.name}</span>
                        </span>
                        <span className={`shrink-0 text-[12px] ${active ? 'font-semibold text-fg' : 'text-fg-muted'}`}>
                          {active ? 'Active' : 'Not started'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {node.climbs.length > 0 && (
              <div className="flex flex-col">
                <h4 className="pb-1 text-[16px] font-semibold">Your climbs</h4>
                <ul data-climbs>
                  {node.climbs.map((c) => (
                    <li key={c.name} className="flex min-h-11 items-center gap-3 border-t border-hair py-1">
                      <span className="min-w-0 flex-1 truncate text-[15px]">{c.name}</span>
                      <span className="text-[13px] text-fg-muted tabular-nums">{c.sends} {c.sends === 1 ? 'send' : 'sends'}</span>
                      <span className="text-[14px] font-semibold tabular-nums">{gradeLabel(c.grade)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        <div data-milestone className="flex flex-col gap-0.5 border-t border-hair pt-3">
          <h4 className="text-[14px] font-semibold">Next milestone</h4>
          <p className="text-[15px] leading-[1.4] text-fg-muted">{next ?? 'Completed at Level 10.'}</p>
        </div>
      </div>
    </section>
  );
}
