// One badge per Crew Map section, over its own floor. A held section wears its crew's initials in the crew's ink,
// an open one is a dashed circle, a contested one is split in the two crews' inks with crossed swords, and a selected
// one is ringed in citron. Under the circle: the section's name, then one line ("Low Tide holds", "Contested", "Open").
import { iconPaths } from '../design/icons';
import { CITRON } from './IsoWall';
import { badgeAriaLabel, badgeLine, type SectionBadge } from './crewMapView';
import type { Box } from './model';

export const BADGE = 30;
const NAME_PX = 12;
const LINE_PX = 11;
/** Space above the circle, and between the circle and the words. */
const TOP = 5;
const GAP = 3;
const CHAR_W = 0.6;
/** Down from the top of a badge's box to the middle of its circle: the point that must lie on the section's floor. */
export const BADGE_ANCHOR_Y = TOP + BADGE / 2;

const PAPER = '#F4F3EE';

/** The box a badge takes on screen: the circle over two lines of words. */
export function markerSize(b: SectionBadge): [number, number] {
  const w = Math.max(BADGE, b.name.length * NAME_PX * CHAR_W, badgeLine(b).length * LINE_PX * CHAR_W) + 6;
  return [Math.ceil(w), TOP + BADGE + GAP + Math.round(NAME_PX * 1.3) + Math.round(LINE_PX * 1.3)];
}

export type PlacedBadge = { id: string; box: Box; badge: SectionBadge; /** 1, or the shrink a crowded badge took. */ scale: number };

const SWORD = iconPaths('sword').line;
const SWORD_PX = 21;

/** A sword from the icon set, centred on the origin and drawn in one ink on a paper edge. */
function Sword({ ink, flip }: { ink: string; flip: boolean }) {
  const s = SWORD_PX / 256;
  return (
    <path d={SWORD} transform={`scale(${flip ? -s : s} ${s}) translate(-128 -128)`} fill={ink} stroke={PAPER} strokeWidth={16} strokeLinejoin="round" paintOrder="stroke" />
  );
}

const point = (cx: number, cy: number, r: number, turn: number) => `${(cx + r * Math.sin(turn * 2 * Math.PI)).toFixed(1)} ${(cy - r * Math.cos(turn * 2 * Math.PI)).toFixed(1)}`;

/** The holder's slice runs from 12 o'clock clockwise for `share` of the circle; the challenger's slice is the rest. */
function pieSlices(cx: number, cy: number, r: number, share: number, ink: string | null, challengerInk: string | null) {
  if (ink === null || challengerInk === null) return [];
  const slice = (from: number, to: number, color: string) => {
    const arc = `M ${point(cx, cy, r, from)} A ${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${point(cx, cy, r, to)}`;
    return { ink: color, arc, d: `M ${cx} ${cy} L ${arc.slice(2)} Z` };
  };
  const at = Math.min(0.999, Math.max(0.001, share));
  return [slice(0, at, ink), slice(at, 1, challengerInk)];
}

export function AreaMarkers({ markers, selected, dimAll, onActivate }: { markers: PlacedBadge[]; selected: string | null; dimAll: boolean; onActivate?: (id: string) => void }) {
  const r = BADGE / 2;
  return (
    <svg className="absolute inset-0 size-full overflow-visible" data-area-markers>
      {markers.map(({ id, box, badge: b, scale }) => {
        const dim = dimAll || (selected !== null && selected !== id);
        const cx = (box[0] + box[2]) / 2;
        const cy = box[1] + TOP + r;
        const nameY = cy + r + GAP + NAME_PX;
        const lineY = nameY + Math.round(LINE_PX * 1.3);
        const halo = { stroke: 'var(--bg)', strokeWidth: 3.5, strokeLinejoin: 'round' as const, paintOrder: 'stroke' };
        const contested = b.line === 'Contested' && b.ink !== null && b.challengerInk !== null;
        const pie = pieSlices(cx, cy, r, b.share, b.ink, b.challengerInk);
        return (
          <g
            key={id}
            data-area-id={id}
            role="button"
            tabIndex={0}
            aria-label={badgeAriaLabel(b)}
            aria-pressed={selected === id}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              e.stopPropagation();
              onActivate?.(id);
            }}
            transform={scale === 1 ? undefined : `translate(${(box[0] + box[2]) / 2} ${box[1]}) scale(${scale}) translate(${-(box[0] + box[2]) / 2} ${-box[1]})`}
            data-badge-state={b.line}
            data-ink={b.ink ?? undefined}
            data-challenger-ink={b.challengerInk ?? undefined}
            opacity={dim ? 0.3 : 1}
            className="area-badge pointer-events-auto cursor-pointer"
            style={{ transition: 'opacity var(--fade-ms) linear' }}
          >
            {/* Invisible touch target over the whole badge, at least 44 px wide. */}
            <rect x={Math.min(box[0], cx - 22)} y={box[1]} width={Math.max(box[2] - box[0], 44)} height={box[3] - box[1]} fill="transparent" />
            <circle data-focus-ring cx={cx} cy={cy} r={r + 6} fill="none" stroke="var(--fg)" strokeWidth={2} strokeDasharray="4 3" />
            {selected === id && <circle data-selected-ring cx={cx} cy={cy} r={r + 4} fill="none" stroke={CITRON} strokeWidth={3} />}
            <circle cx={cx} cy={cy} r={r + 2.5} fill="var(--bg)" />
            {b.ink === null ? (
              <circle data-badge="open" cx={cx} cy={cy} r={r - 0.5} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.5} strokeDasharray="3 3" />
            ) : contested ? (
              <>
                {/* A pie from 12 o'clock, clockwise: the holder's ink for its share, the challenger's for the rest. */}
                <circle data-badge="contested" cx={cx} cy={cy} r={r} fill={PAPER} />
                {pie.map((p) => (
                  <g key={p.ink}>
                    <path d={p.d} fill={p.ink} fillOpacity={0.3} />
                    <path d={p.arc} fill="none" stroke={p.ink} strokeWidth={2.5} />
                  </g>
                ))}
                <g transform={`translate(${cx - 1} ${cy})`}>
                  <Sword ink={b.ink} flip={false} />
                </g>
                <g transform={`translate(${cx + 1} ${cy})`}>
                  <Sword ink={b.challengerInk!} flip />
                </g>
              </>
            ) : (
              <>
                <circle data-badge="held" cx={cx} cy={cy} r={r} fill={b.ink} />
                <text x={cx} y={cy + 4.5} textAnchor="middle" fontSize={b.initials!.length > 1 ? 11 : 13} fontWeight={800} fill="#fff" stroke="#171326" strokeWidth={2.4} strokeLinejoin="round" paintOrder="stroke">
                  {b.initials}
                </text>
              </>
            )}
            <text data-marker-name x={cx} y={nameY} textAnchor="middle" fontSize={NAME_PX} fontWeight={700} fill="var(--fg)" {...halo}>
              {b.name}
            </text>
            <text data-marker-line x={cx} y={lineY} textAnchor="middle" fontSize={LINE_PX} fontWeight={600} fill="var(--fg-muted)" {...halo}>
              {badgeLine(b)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
