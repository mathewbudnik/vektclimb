// One marker per area on the map (spec 2026-11-25-map-area-markers): a round badge with the holder's
// initials in their ink (an empty dashed circle when open), a status icon only when the area is
// contested or fading, and under it the area's name and who holds it, in words. A tap frames the area.
import { iconPaths } from '../design/icons';
import type { Marker } from './areaMarker';
import type { Box } from './model';

export const BADGE = 28;
const NAME_PX = 12;
const HOLDER_PX = 11;
/** Space above the badge for the status icon, and between the badge and the words. */
const TOP = 4;
const GAP = 3;
const CHAR_W = 0.6;

const FILL = { c: 'var(--ink-cobalt)', v: 'var(--ink-vermilion)' } as const;
const WORDS = { c: 'var(--ink-cobalt)', v: 'var(--ink-vermilion-text)', k: 'var(--fg-muted)' } as const;

/** The box a marker takes on screen: the badge over two lines of words. */
export function markerSize(m: Marker): [number, number] {
  const w = Math.max(BADGE, m.name.length * NAME_PX * CHAR_W, m.holder.length * HOLDER_PX * CHAR_W) + 6;
  return [Math.ceil(w), TOP + BADGE + GAP + Math.round(NAME_PX * 1.3) + Math.round(HOLDER_PX * 1.3)];
}

export type PlacedMarker = { id: string; box: Box; marker: Marker };

function Status({ kind, x, y }: { kind: 'contested' | 'fading'; x: number; y: number }) {
  const p = iconPaths(kind === 'contested' ? 'sword' : 'hourglass');
  const s = 11;
  return (
    <g data-status-icon={kind} transform={`translate(${x} ${y})`}>
      <circle r={8.5} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.25} />
      <g transform={`translate(${-s / 2} ${-s / 2}) scale(${s / 256})`} fill="var(--fg)">
        <path d={p.fill} opacity={0.2} />
        <path d={p.line} />
      </g>
    </g>
  );
}

export function AreaMarkers({ markers, selected, dimAll }: { markers: PlacedMarker[]; selected: string | null; dimAll: boolean }) {
  const r = BADGE / 2;
  return (
    <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" data-area-markers>
      {markers.map(({ id, box, marker: m }) => {
        const dim = dimAll || (selected !== null && selected !== id);
        const cx = (box[0] + box[2]) / 2;
        const cy = box[1] + TOP + r;
        const nameY = cy + r + GAP + NAME_PX;
        const holderY = nameY + Math.round(HOLDER_PX * 1.3);
        const halo = { stroke: 'var(--bg)', strokeWidth: 3, strokeLinejoin: 'round' as const, paintOrder: 'stroke' };
        return (
          <g
            key={id}
            data-area-id={id}
            data-ink={m.ink}
            data-status={m.status ?? 'none'}
            opacity={dim ? 0.3 : 1}
            className="pointer-events-auto cursor-pointer"
            style={{ transition: 'opacity var(--fade-ms) linear' }}
          >
            {/* Invisible touch target over the whole marker, at least 44 px wide. */}
            <rect x={Math.min(box[0], cx - 22)} y={box[1]} width={Math.max(box[2] - box[0], 44)} height={box[3] - box[1]} fill="transparent" />
            <circle cx={cx} cy={cy} r={r + 2} fill="var(--bg)" />
            {m.initial === null ? (
              <circle data-badge="open" cx={cx} cy={cy} r={r - 1} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.5} strokeDasharray="3 3" />
            ) : (
              <>
                <circle data-badge={m.ink} cx={cx} cy={cy} r={r} fill={FILL[m.ink as 'c' | 'v']} />
                <text x={cx} y={cy + (m.initial.length > 1 ? 4 : 4.5)} textAnchor="middle" fontSize={m.initial.length > 1 ? 11 : 13} fontWeight={800} fill="#fff">
                  {m.initial}
                </text>
              </>
            )}
            {m.status && <Status kind={m.status} x={cx + r * 0.8} y={cy - r * 0.8} />}
            <text data-marker-name x={cx} y={nameY} textAnchor="middle" fontSize={NAME_PX} fontWeight={700} fill="var(--fg)" {...halo}>
              {m.name}
            </text>
            <text data-marker-holder x={cx} y={holderY} textAnchor="middle" fontSize={HOLDER_PX} fontWeight={600} fill={WORDS[m.ink]} {...halo}>
              {m.holder}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
