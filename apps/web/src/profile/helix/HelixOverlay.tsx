// Projected Swiss architectural diagram overlay for the Mastery Helix:
// - 5 discrete send-segment arcs on in-progress nodes
// - Indigo checkmark completion seals on Mastered nodes
// - Spotlight label culling & Divisions-style elevation ticks.
import { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ProjectionFrame } from './HelixCanvas';
import {
  HELIX_INDIGO,
  RUNG_SPECS,
  helixMetrics,
  SENDS_PER_LEVEL,
  levelSegments,
  linkedNodesFor,
  nodeLevel,
  nodeState,
  signatureNodes,
  type HelixMastery,
  type StyleNode,
} from './model';
import type { HelixNavState } from './useHelixNav';
import { useDomTheme } from '../../design/useDomTheme';

export type OverlayHandle = {
  update: (frame: ProjectionFrame) => void;
};

type Props = {
  mastery: HelixMastery;
  nav: HelixNavState;
  onInspect: () => void;
  onSelectNode: (node: StyleNode) => void;
  onScrubRung: (rung: number) => void;
};

const RING_R = 10;
const RING_C = 2 * Math.PI * RING_R;
const SEG_LEN = RING_C / SENDS_PER_LEVEL;
const SEG_GAP = 3.2;
const SEG_DASH = SEG_LEN - SEG_GAP;
const TICK_HALF = 22;

/** Ticker text for a rung: its grade, then the styles you have actually lit there. */
function rungReadout(mastery: HelixMastery, rung: number): string {
  const label = RUNG_SPECS[Math.max(0, Math.min(RUNG_SPECS.length - 1, rung))]!.label;
  const lit = mastery.nodes
    .filter((n) => n.rung === rung && nodeState(n) !== 'locked')
    .sort((a, b) => b.mastery - a.mastery)
    .map((n) => n.name);
  return `${label} · ${lit.length > 0 ? lit.join(' · ') : 'Nothing lit yet'}`;
}

export const HelixOverlay = forwardRef<OverlayHandle, Props>(function HelixOverlay(
  { mastery, nav, onInspect, onSelectNode, onScrubRung },
  ref,
) {
  const sigs = useMemo(() => signatureNodes(mastery, 3), [mastery]);
  const { totalSends, visibleRungs } = useMemo(() => helixMetrics(mastery), [mastery]);
  const dayOne = totalSends === 0;
  const dark = useDomTheme() === 'dark';
  const sigIds = useMemo(() => new Set(sigs.map((s) => s.id)), [sigs]);

  const spotlightIds = useMemo(() => {
    if (nav.depth !== 'node' || !nav.nodeId) return null;
    const set = new Set<string>([nav.nodeId]);
    for (const l of linkedNodesFor(mastery, nav.nodeId)) set.add(l.node.id);
    return set;
  }, [mastery, nav.depth, nav.nodeId]);

  const leaderRefs = useRef<Record<string, { line: SVGPathElement | null; tag: HTMLButtonElement | null }>>({});
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const focalRef = useRef<HTMLSpanElement | null>(null);
  const lastFrontRung = useRef(-1);
  const navRef = useRef(nav);
  navRef.current = nav;
  const spotlightRef = useRef(spotlightIds);
  spotlightRef.current = spotlightIds;
  const lastFrameRef = useRef<ProjectionFrame | null>(null);
  const tickRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Pinned: the renderer reports each rung's screen y, so Inspect ticks sit beside their rung instead of spread evenly.
  const [pinnedTicks, setPinnedTicks] = useState(false);
  const pinnedRef = useRef(false);

  const applyFrame = useCallback(
    (frame: ProjectionFrame) => {
      lastFrameRef.current = frame;
      const curNav = navRef.current;
      const curSpotlight = spotlightRef.current;

      if (curNav.depth === 'orbit' && frame.frontRung !== lastFrontRung.current) {
        lastFrontRung.current = frame.frontRung;
        if (focalRef.current) {
          focalRef.current.textContent = rungReadout(mastery, frame.frontRung);
        }
      }

      if (curNav.depth === 'orbit') {
        const cx = frame.width / 2;
        for (const sig of sigs) {
          const p = frame.nodes[sig.id];
          const refs = leaderRefs.current[sig.id];
          if (!p || !refs) continue;

          const visible = p.inView && p.frontness > 0.08 && p.y < frame.height - 56 && p.y > 22;
          const goRight = p.x >= cx;
          const margin = Math.min(134, Math.round(frame.width * 0.34));
          const elbowX = goRight ? Math.min(frame.width - margin - 14, p.x + 22) : Math.max(margin + 14, p.x - 22);
          const endX = goRight ? Math.min(frame.width - margin, elbowX + 16) : Math.max(margin, elbowX - 16);
          const tagY = Math.max(20, Math.min(frame.height - 56, p.y - 8));

          if (refs.line) {
            refs.line.setAttribute(
              'd',
              `M${p.x.toFixed(1)},${p.y.toFixed(1)} L${elbowX.toFixed(1)},${tagY.toFixed(1)} L${endX.toFixed(1)},${tagY.toFixed(1)}`,
            );
            refs.line.style.opacity = visible ? '0.65' : '0';
          }
          if (refs.tag) {
            refs.tag.style.opacity = visible ? '1' : '0';
            refs.tag.style.pointerEvents = visible ? 'auto' : 'none';
            refs.tag.style.transform = goRight
              ? `translate3d(${endX.toFixed(1)}px, ${tagY.toFixed(1)}px, 0) translate(0%, -50%)`
              : `translate3d(${endX.toFixed(1)}px, ${tagY.toFixed(1)}px, 0) translate(-100%, -50%)`;
          }
        }
      }

      const pin = frame.rungYs != null;
      if (pin !== pinnedRef.current) {
        pinnedRef.current = pin;
        setPinnedTicks(pin);
      }
      if (pin && curNav.depth !== 'orbit') {
        const ys = frame.rungYs!;
        tickRefs.current.forEach((el, rung) => {
          if (!el) return;
          const y = ys[rung];
          // Inset by half a 44 px tick so a tick is never half clipped at the stage edge.
          const inStage = y != null && y >= TICK_HALF && y <= frame.height - TICK_HALF;
          el.style.visibility = inStage ? 'visible' : 'hidden';
          if (inStage) el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) translate(0, -50%)`;
        });
      }

      if (curNav.depth !== 'orbit') {
        for (const n of mastery.nodes) {
          const p = frame.nodes[n.id];
          const el = nodeRefs.current[n.id];
          if (!el || !p) continue;
          if (!p.inView) {
            el.style.opacity = '0';
            el.style.visibility = 'hidden';
            el.style.pointerEvents = 'none';
            continue;
          }

          const inPillar = curNav.focusPillar == null || n.pillar === curNav.focusPillar;
          const inRungBand = curNav.focusPillar != null || Math.abs(n.rung - curNav.focusRung) <= 2;
          const inNodeSpotlight = curSpotlight == null || curSpotlight.has(n.id);
          const isFront = p.frontness > -0.28 || curNav.nodeId === n.id;

          const show = inPillar && inRungBand && inNodeSpotlight && isFront;
          if (!show) {
            el.style.opacity = '0';
            el.style.visibility = 'hidden';
            el.style.pointerEvents = 'none';
            continue;
          }

          const clampedX = Math.max(24, Math.min(frame.width - 115, p.x));
          el.style.visibility = 'visible';
          el.style.opacity = curNav.nodeId && curNav.nodeId !== n.id ? '0.85' : '1';
          el.style.pointerEvents = 'auto';
          el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-12px, -50%)`;
        }
      }
    },
    [mastery.nodes, sigs],
  );

  useImperativeHandle(ref, () => ({ update: applyFrame }), [applyFrame]);

  useLayoutEffect(() => {
    lastFrontRung.current = -1;
  }, [dayOne]);

  useLayoutEffect(() => {
    if (lastFrameRef.current) applyFrame(lastFrameRef.current);
  }, [nav, applyFrame, pinnedTicks]);

  const isOrbit = nav.depth === 'orbit';
  const pinned = pinnedTicks && !isOrbit;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Left-side Divisions-style elevation ticks */}
      <div
        key={pinned ? 'pinned' : 'spread'}
        aria-label="Grade elevation scale"
        className={
          pinned
            ? 'pointer-events-auto absolute inset-y-0 left-3 z-10'
            : `absolute top-8 bottom-14 left-3 z-10 flex flex-col-reverse justify-between ${isOrbit ? 'pointer-events-none opacity-65' : 'pointer-events-auto'}`
        }
      >
        {RUNG_SPECS.slice(0, visibleRungs).map((r) => {
          const active = !isOrbit && nav.focusRung === r.rung;
          return isOrbit ? (
            <div key={r.rung} className="flex items-center gap-1.5">
              <span className="h-px w-2.5 bg-hair-strong" />
              <span className="text-caption font-medium tabular-nums text-fg-muted">{r.label}</span>
            </div>
          ) : (
            <button
              key={r.rung}
              type="button"
              data-rung-scrub={r.rung}
              ref={(el) => {
                tickRefs.current[r.rung] = el;
              }}
              onClick={() => onScrubRung(r.rung)}
              style={pinned ? { visibility: 'hidden' } : undefined}
              className={`vekt-press flex min-h-11 items-center gap-1.5 text-left text-caption tabular-nums transition-colors ${pinned ? 'absolute top-0 left-0' : ''} ${
                active ? 'font-bold text-fg' : 'font-medium text-fg-muted hover:text-fg'
              }`}
            >
              <span className={`h-px transition-all ${active ? 'w-5 bg-fg' : 'w-2.5 bg-hair-strong'}`} />
              <span>{r.label}</span>
            </button>
          );
        })}
      </div>

      {/* Depth 1: Clean 1px leader lines + signature callouts */}
      {isOrbit && sigs.length > 0 && (
        <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
          {sigs.map((sig) => (
            <path
              key={sig.id}
              ref={(el) => {
                leaderRefs.current[sig.id] = { line: el, tag: leaderRefs.current[sig.id]?.tag ?? null };
              }}
              fill="none"
              stroke="var(--ink-ink)"
              strokeWidth="1"
              opacity="0"
            />
          ))}
        </svg>
      )}

      {isOrbit &&
        sigs.map((sig) => {
          if (!sigIds.has(sig.id)) return null;
          const lvl = nodeLevel(sig);
          const done = nodeState(sig) === 'mastered';
          return (
            <button
              key={sig.id}
              type="button"
              data-signature-callout={sig.id}
              ref={(el) => {
                leaderRefs.current[sig.id] = { line: leaderRefs.current[sig.id]?.line ?? null, tag: el };
              }}
              onClick={() => onSelectNode(sig)}
              style={{ opacity: 0 }}
              className="absolute top-0 left-0 z-10 inline-flex min-h-11 items-center text-caption font-semibold whitespace-nowrap text-fg active:scale-95"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full bg-tile/92 px-2 py-0.5">
                <span
                  className="inline-grid size-3.5 place-items-center rounded-full text-[9px] font-bold text-white"
                  style={{ background: HELIX_INDIGO }}
                  aria-hidden="true"
                >
                  {done ? '✓' : ''}
                </span>
                <span>{sig.name}</span>
                <span className="font-normal text-fg-muted tabular-nums">L{lvl}</span>
              </span>
            </button>
          );
        })}

      {/* Depth 1 bottom bar */}
      {isOrbit && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-3">
          <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-2xl bg-tile/90 px-3 py-1.5 text-meta text-fg-muted">
            <span className="size-2 shrink-0 rounded-full bg-indigo" aria-hidden="true" />
            {dayOne ? (
              <span data-day-one-hint className="leading-snug font-medium text-fg">
                Scout a climb you sent to light its style
              </span>
            ) : (
              <span ref={focalRef} data-focal-readout className="leading-snug font-medium text-fg tabular-nums">
                {rungReadout(mastery, sigs[0]?.rung ?? 4)}
              </span>
            )}
          </div>
          <button
            type="button"
            data-helix-inspect
            onClick={onInspect}
            className="vekt-press pointer-events-auto min-h-11 shrink-0 rounded-full border border-hair-strong bg-tile px-4 text-body font-semibold text-fg hover:border-fg"
          >
            Inspect
          </button>
        </div>
      )}

      {/* Depth 2 & 3: 5-segment progress dials + Indigo checkmark completion seals */}
      {!isOrbit &&
        mastery.nodes
          .filter((node) => node.rung < visibleRungs)
          .map((node) => {
          const st = nodeState(node);
          const lvl = nodeLevel(node);
          const segsLit = levelSegments(node);
          const selected = nav.nodeId === node.id;

          return (
            <button
              key={node.id}
              type="button"
              data-target={`node:${node.id}`}
              data-node-state={st}
              aria-label={`${node.name}, ${st === 'mastered' ? `mastered level ${lvl}` : lvl === 0 ? 'locked' : `level ${lvl}`}`}
              ref={(el) => {
                nodeRefs.current[node.id] = el;
              }}
              onClick={() => onSelectNode(node)}
              style={{ opacity: 0 }}
              className="absolute top-0 left-0 z-10 flex min-h-11 items-center gap-1.5 rounded-full focus-visible:outline-indigo"
            >
              <svg viewBox="0 0 26 26" className="size-6 shrink-0" aria-hidden="true">
                {st === 'mastered' ? (
                  <>
                    <circle
                      cx="13"
                      cy="13"
                      r={RING_R + 0.5}
                      fill={HELIX_INDIGO}
                      stroke="var(--ink-ink)"
                      strokeWidth={selected ? 2 : 1.25}
                    />
                    <path
                      d="M8.5 13.2 11.4 16.1 17.5 10"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                ) : (
                  <>
                    <circle
                      cx="13"
                      cy="13"
                      r={RING_R}
                      fill="var(--bg)"
                      fillOpacity={st === 'locked' ? 0.72 : 0.96}
                      stroke={st === 'locked' ? 'var(--ink-ink)' : 'none'}
                      strokeOpacity={0.35}
                      strokeWidth={1.25}
                      strokeDasharray={st === 'locked' ? '3 2.5' : undefined}
                    />
                    {st === 'progress' &&
                      Array.from({ length: SENDS_PER_LEVEL }, (_, i) => {
                        const offset = -i * SEG_LEN + SEG_GAP / 2;
                        const lit = i < segsLit;
                        return (
                          <circle
                            key={i}
                            cx="13"
                            cy="13"
                            r={RING_R}
                            fill="none"
                            stroke={lit ? HELIX_INDIGO : 'var(--hair-strong)'}
                            strokeWidth={selected ? 2.8 : 2.3}
                            strokeDasharray={`${SEG_DASH} ${RING_C - SEG_DASH}`}
                            strokeDashoffset={offset}
                            transform="rotate(-90 13 13)"
                          />
                        );
                      })}
                  </>
                )}
              </svg>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-caption leading-tight whitespace-nowrap ${
                  selected
                    ? 'border-fg bg-fg font-bold text-bg'
                    : st === 'mastered'
                      ? 'border-indigo/60 bg-tile/95 font-semibold text-fg'
                      : st === 'locked'
                        ? 'border-hair bg-tile/90 text-fg-muted'
                        : 'border-hair-strong bg-tile/95 font-semibold text-fg'
                }`}
              >
                {st === 'mastered' && (
                  <span className="font-bold" style={{ color: selected ? (dark ? HELIX_INDIGO : '#B98CFF') : 'var(--ink-yours-text)' }} aria-hidden="true">
                    ✓
                  </span>
                )}
                <span>{node.name}</span>
                {lvl > 0 && (
                  <span className={`tabular-nums ${selected ? 'text-bg/80' : 'text-fg-muted'}`}>
                    L{lvl}
                  </span>
                )}
              </span>
            </button>
          );
        })}
    </div>
  );
});
