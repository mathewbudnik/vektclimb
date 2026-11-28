// One marker per area on the map: pure Paper/Ink/Indigo/Red Swiss cartography. Held areas wear their holder ink,
// contested areas split Indigo/Red diagonally with a clear clash mark, fading holds wear a dashed alert ring — zero pills or clip-art.
import { VektGlyphContent } from '../design/icons';
import type { Marker } from './areaMarker';
import type { Box } from './model';

export const BADGE = 30;
const NAME_PX = 12;
const HOLDER_PX = 11;
/** Space above the badge for the status emblem, and between the badge and the words. */
const TOP = 5;
const GAP = 3;
const CHAR_W = 0.6;

const FILL = { c: 'var(--ink-cobalt)', v: 'var(--ink-vermilion)' } as const;
const WORDS = { c: 'var(--ink-cobalt)', v: 'var(--ink-vermilion-text)', k: 'var(--fg-muted)' } as const;
const STATUS_COPY = { contested: 'Contested', fading: 'Fading' } as const;

/** The box a marker takes on screen: the badge over two (or three when contested/fading) clean typographic lines. */
export function markerSize(m: Marker): [number, number] {
  const statusText = m.status ? STATUS_COPY[m.status] : '';
  const w = Math.max(BADGE + (m.status ? 14 : 0), m.name.length * NAME_PX * CHAR_W, m.holder.length * HOLDER_PX * CHAR_W, statusText.length * HOLDER_PX * CHAR_W) + 6;
  const statusH = m.status ? Math.round(HOLDER_PX * 1.2) : 0;
  return [Math.ceil(w), TOP + BADGE + GAP + Math.round(NAME_PX * 1.3) + Math.round(HOLDER_PX * 1.3) + statusH];
}

export type PlacedMarker = { id: string; box: Box; marker: Marker };

function Status({ kind, x, y }: { kind: 'contested' | 'fading'; x: number; y: number }) {
  return (
    <g data-status-icon={kind} transform={`translate(${x} ${y})`}>
      <circle r={10} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.35} />
      <svg x={-7.5} y={-7.5} width={15} height={15} viewBox="0 0 48 48" className="vk-svg" data-surface="paper">
        <VektGlyphContent name={kind} />
      </svg>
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
        const halo = { stroke: 'var(--bg)', strokeWidth: 3.5, strokeLinejoin: 'round' as const, paintOrder: 'stroke' };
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
            <circle cx={cx} cy={cy} r={r + 2.5} fill="var(--bg)" />
            {m.initial === null ? (
              <circle data-badge="open" cx={cx} cy={cy} r={r - 0.5} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.5} strokeDasharray="3 3" />
            ) : m.status === 'contested' ? (
              <>
                {/* Split battle circle: Indigo vs Coral Red diagonally divided cleanly on Ink */}
                <circle data-badge={m.ink} cx={cx} cy={cy} r={r} fill={FILL[m.ink as 'c' | 'v']} />
                <path
                  d={`M ${(cx + r * 0.707).toFixed(1)} ${(cy - r * 0.707).toFixed(1)} A ${r} ${r} 0 0 1 ${(cx - r * 0.707).toFixed(1)} ${(cy + r * 0.707).toFixed(1)} Z`}
                  fill={m.ink === 'c' ? 'var(--ink-vermilion)' : 'var(--ink-cobalt)'}
                />
                <line
                  x1={cx - r * 0.707}
                  y1={cy + r * 0.707}
                  x2={cx + r * 0.707}
                  y2={cy - r * 0.707}
                  stroke="var(--fg)"
                  strokeWidth={1.25}
                />
                <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--fg)" strokeWidth={1.25} />
                <text x={cx} y={cy + (m.initial.length > 1 ? 4 : 4.5)} textAnchor="middle" fontSize={m.initial.length > 1 ? 11 : 13} fontWeight={800} fill="#fff" stroke="#141414" strokeWidth={2.4} paintOrder="stroke">
                  {m.initial}
                </text>
              </>
            ) : (
              <>
                <circle
                  data-badge={m.ink}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={FILL[m.ink as 'c' | 'v']}
                  fillOpacity={m.status === 'fading' ? 0.78 : 1}
                  stroke={m.status === 'fading' ? 'var(--fg)' : 'none'}
                  strokeWidth={m.status === 'fading' ? 1.5 : 0}
                  strokeDasharray={m.status === 'fading' ? '3.5 2.5' : undefined}
                />
                <text x={cx} y={cy + (m.initial.length > 1 ? 4 : 4.5)} textAnchor="middle" fontSize={m.initial.length > 1 ? 11 : 13} fontWeight={800} fill="#fff">
                  {m.initial}
                </text>
              </>
            )}
            {m.status && <Status kind={m.status} x={cx + r * 0.85} y={cy - r * 0.75} />}
            <text data-marker-name x={cx} y={nameY} textAnchor="middle" fontSize={NAME_PX} fontWeight={700} fill="var(--fg)" {...halo}>
              {m.name}
            </text>
            <text data-marker-holder x={cx} y={holderY} textAnchor="middle" fontSize={HOLDER_PX} fontWeight={600} fill={WORDS[m.ink]} {...halo}>
              {m.holder}
            </text>
            {m.status && (
              <text
                data-marker-status
                x={cx}
                y={holderY + Math.round(HOLDER_PX * 1.18)}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={700}
                letterSpacing="0.03em"
                fill={m.status === 'contested' ? 'var(--ink-cobalt)' : 'var(--ink-vermilion-text)'}
                {...halo}
              >
                {STATUS_COPY[m.status]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
