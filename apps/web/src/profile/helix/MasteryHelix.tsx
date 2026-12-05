// Mastery Helix hero + expandable full-screen inspect stage, styled to match Map & Divisions:
// - Clean typographic hierarchy (no boxy badges around numbers or metadata)
// - Rounded VEKT pill toggles for All / Terrain / Holds / Movement spotlight filtering
// - Depth 1 inline Orbit -> Depth 2 full-screen Inspect -> Depth 3 Strava-style NodeSheet.
import type { StyleId } from '@vekt/shared/styles';
import { useReducedMotion } from 'motion/react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectionFrame } from './HelixCanvas';
import { HelixFlat } from './HelixFlat';
import { HelixOverlay, type OverlayHandle } from './HelixOverlay';
import { NodeSheet } from './NodeSheet';
import {
  PILLAR_IDS,
  PILLAR_TITLE,
  PILLAR_UI_COLOR,
  RUNG_SPECS,
  findNode,
  helixMetrics,
  nextStyle,
  nodeState,
  type HelixMastery,
  type PillarId,
} from './model';
import { STYLE_BLURB } from './blurbs';
import { useHelixNav } from './useHelixNav';
import { useWideScreen } from './useWideScreen';

const LazyHelixCanvas = lazy(() => import('./HelixCanvas').then((m) => ({ default: m.HelixCanvas })));

export function MasteryHelix({ mastery }: { mastery: HelixMastery }) {
  const reduced = useReducedMotion() ?? false;
  const controls = useHelixNav(mastery);
  const wide = useWideScreen();
  const { nav, enterInspect, focusRungAt, syncFocusRung, openNode, back } = controls;
  const overlayRef = useRef<OverlayHandle>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // Phones draw the light SVG helix; "3D" in the Inspect header swaps in three.js until the climber goes back to Orbit.
  const [force3d, setForce3d] = useState(false);
  if (nav.depth === 'orbit' && force3d) setForce3d(false);
  const use3d = wide || force3d;
  // The 3D canvas mounts once the stage has been on screen, and its loop stops while off screen or the tab is hidden.
  const [stageSeen, setStageSeen] = useState(false);
  const [stageActive, setStageActive] = useState(true);
  // The drawing and its labels mount one task after the first paint, so opening You paints the header and mix
  // without the helix's setup in the same long task (mobile UI plan rule 11).
  const [drawReady, setDrawReady] = useState(false);
  useEffect(() => {
    let timer = 0;
    const raf = requestAnimationFrame(() => {
      timer = window.setTimeout(() => setDrawReady(true), 0);
    });
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, []);

  const metrics = useMemo(() => helixMetrics(mastery), [mastery]);
  const selectedNode = nav.nodeId ? findNode(mastery, nav.nodeId) : null;
  const expanded = nav.depth !== 'orbit';

  const handleProject = useCallback((frame: ProjectionFrame) => {
    overlayRef.current?.update(frame);
  }, []);

  const handleRungFocus = useCallback(
    (rung: number) => {
      syncFocusRung(rung);
    },
    [syncFocusRung],
  );

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, back]);

  useEffect(() => {
    const el = stageRef.current;
    if (!use3d || !el || typeof IntersectionObserver !== 'function') {
      if (use3d) setStageSeen(true);
      return;
    }
    let onScreen = false;
    const update = () => setStageActive(onScreen && document.visibilityState !== 'hidden');
    const io = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1]?.isIntersecting ?? onScreen;
      if (onScreen) setStageSeen(true);
      update();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', update);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [use3d]);

  // Lock page scroll while the full-screen stage is open; restore it on close or unmount.
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [expanded]);

  const dayOne = metrics.totalSends === 0;
  const litIn = (p: PillarId | null) => mastery.nodes.filter((n) => (p == null || n.pillar === p) && nodeState(n) !== 'locked').length;
  const next = expanded ? nextStyle(mastery, nav.focusPillar) : null;

  const rungLabel = RUNG_SPECS[nav.focusRung]?.label ?? 'V4';
  const inspectTitle = selectedNode
    ? selectedNode.name
    : nav.focusPillar
      ? `${PILLAR_TITLE[nav.focusPillar]} · ${rungLabel}`
      : `All styles · ${rungLabel}`;

  // Depth 1 pillar summary: thin proportion line + Map-style rounded pills. Phones read it before the drawing.
  const pillarMix = (
    <div data-helix-mix className={wide ? 'flex flex-col gap-2.5 pt-1' : 'flex flex-col gap-2.5'}>
      {/* Day one has no mix to show: no grey line for data that is not there yet; the pills count styles instead. */}
      {metrics.totalSends > 0 && (
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-hair" aria-hidden="true">
          {PILLAR_IDS.map((p) => (
            <div
              key={p}
              style={{
                width: `${metrics.totalSends === 0 ? 0 : Math.round(metrics.pillarShare[p] * 100)}%`,
                background: PILLAR_UI_COLOR[p],
              }}
            />
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Inspect pillar">
        {PILLAR_IDS.map((p) => {
          return (
            <button
              key={p}
              type="button"
              data-pillar-pill={p}
              onClick={() => enterInspect({ pillar: p })}
              className="vekt-press inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-full border border-hair-strong bg-tile px-1.5 text-[11px] font-semibold whitespace-nowrap hover:border-fg sm:gap-1.5 sm:px-3 sm:text-[13px]"
            >
              <span
                className="size-2 shrink-0 rounded-full ring-1 ring-ink/25"
                style={{ background: PILLAR_UI_COLOR[p] }}
                aria-hidden="true"
              />
              <span>{PILLAR_TITLE[p]}</span>
              <span className="font-normal text-fg-muted tabular-nums">
                {dayOne ? '0/10' : `${Math.round(metrics.pillarShare[p] * 100)}%`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const helixProps = { mastery, controls, reduced, onProject: handleProject, onRungFocus: handleRungFocus };
  const overlay = (
    <HelixOverlay
      // Remount on a renderer swap so the old renderer's last positions never show while the new one loads.
      key={use3d ? '3d' : 'flat'}
      ref={overlayRef}
      mastery={mastery}
      nav={nav}
      onInspect={() => enterInspect()}
      onSelectNode={openNode}
      onScrubRung={(rung) => focusRungAt(rung)}
    />
  );

  return (
    <div data-mastery-helix data-depth={nav.depth} className="flex min-w-0 flex-col gap-3">
      {/* Clean typographic header (matches Divisions header: bold title left, muted count right, zero boxes) */}
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2 data-helix-archetype className="text-[20px] leading-tight font-bold">
            {metrics.archetype}
          </h2>
          <p className="mt-0.5 text-[14px] text-fg-muted tabular-nums">
            {dayOne ? (
              <span data-day-one-hint>Send a climb, then scout its style to light your first one.</span>
            ) : (
              `Level ${metrics.overallLevel} · ${metrics.masteredCount} mastered`
            )}
          </p>
        </div>
        {/* Counts only sends of climbs with a style, so "0 sends" after real sends read as lost climbs. */}
        <span data-helix-sends className="shrink-0 text-[15px] text-fg-muted tabular-nums">
          {metrics.totalSends === 0 ? '0 of 30 styles' : `${metrics.totalSends} ${metrics.totalSends === 1 ? 'send' : 'sends'}`}
        </span>
      </div>

      {!wide && pillarMix}

      {/* Stage container: seamless on paper in Orbit, cleanly expands above TabBar in Inspect/Node */}
      <div
        ref={stageRef}
        data-helix-stage
        className={
          expanded
            ? 'fixed inset-x-0 top-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex flex-col bg-bg lg:top-0 lg:right-0 lg:bottom-0 lg:left-[240px]'
            : `relative -mx-4 flex h-[340px] flex-col border-y border-hair bg-bg lg:mx-0 lg:h-[500px] lg:border-y lg:border-hair`
        }
      >
        {expanded && (
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-hair px-3 lg:px-6">
            <button
              type="button"
              data-helix-back
              onClick={back}
              className="vekt-press -ml-1 inline-flex min-h-11 items-center gap-1 px-2 text-[15px] font-semibold"
            >
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
                <path d="M10 2 4 8l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Back
            </button>
            <span data-helix-inspect-title className="truncate text-[16px] font-bold">
              {inspectTitle}
            </span>
            {wide ? (
              <span className="text-[13px] text-fg-muted">
                {nav.depth === 'inspect' ? 'Drag to rotate · Tap style' : PILLAR_TITLE[selectedNode?.pillar ?? 'terrain']}
              </span>
            ) : (
              <button
                type="button"
                data-helix-3d
                aria-pressed={force3d}
                onClick={() => setForce3d((on) => !on)}
                className="vekt-press min-h-11 shrink-0 rounded-full border border-hair-strong px-3 text-[14px] font-semibold"
              >
                {force3d ? '2D' : '3D'}
              </button>
            )}
          </div>
        )}

        <div className="relative min-h-0 flex-1 overflow-hidden">
          {!drawReady ? (
            <HelixPending />
          ) : use3d ? (
            <div data-helix-renderer="3d" className="size-full">
              {stageSeen ? (
                <Suspense fallback={<HelixPending />}>
                  <LazyHelixCanvas {...helixProps} active={stageActive}>
                    {overlay}
                  </LazyHelixCanvas>
                </Suspense>
              ) : (
                <HelixPending />
              )}
            </div>
          ) : (
            <HelixFlat {...helixProps}>{overlay}</HelixFlat>
          )}

          {selectedNode && nav.depth === 'node' && (
            <NodeSheet
              mastery={mastery}
              node={selectedNode}
              onSelectNode={openNode}
              onClose={back}
            />
          )}
        </div>

        {/* Spotlight pillar switcher in expanded Inspect mode: VEKT rounded pill control */}
        {expanded && nav.depth === 'inspect' && (
          <div className="flex shrink-0 flex-col items-center gap-2 border-t border-hair bg-bg px-3 py-2">
            {next && (
              <button
                type="button"
                data-next-style={next.id}
                onClick={() => openNode(next)}
                className="vekt-press flex min-h-14 w-full max-w-[440px] items-center gap-3 rounded-2xl border border-hair-strong bg-tile px-3 py-2 text-left"
              >
                <span className="size-4 shrink-0 rounded-full" style={{ background: PILLAR_UI_COLOR[next.pillar] }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-tight font-bold">
                    {dayOne ? 'Start with' : 'Next'}: {next.name}
                    <span className="font-medium text-fg-muted"> · {RUNG_SPECS[next.rung]!.label}</span>
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-fg-muted">{STYLE_BLURB[next.id as StyleId]}</span>
                </span>
                <span className="shrink-0 text-[13px] text-fg-muted tabular-nums">
                  {litIn(nav.focusPillar)}/{nav.focusPillar ? 10 : 30} lit
                </span>
              </button>
            )}
            <div
              className="grid w-full max-w-[440px] grid-cols-4 rounded-full border border-hair-strong p-0.5 text-[13px] font-semibold"
              role="group"
              aria-label="Spotlight pillar"
            >
              <button
                type="button"
                data-inspect-pillar="all"
                aria-pressed={nav.focusPillar === null}
                onClick={() => enterInspect({ pillar: null, rung: nav.focusRung })}
                className={`vekt-press min-h-11 rounded-full px-2 transition-colors ${
                  nav.focusPillar === null ? 'bg-fg text-bg' : 'text-fg-muted hover:text-fg'
                }`}
              >
                All
              </button>
              {PILLAR_IDS.map((p) => {
                const active = nav.focusPillar === p;
                return (
                  <button
                    key={p}
                    type="button"
                    data-inspect-pillar={p}
                    aria-pressed={active}
                    onClick={() => enterInspect({ pillar: p })}
                    className={`vekt-press min-h-11 rounded-full px-2 transition-colors ${
                      active ? 'bg-fg text-bg' : 'text-fg-muted hover:text-fg'
                    }`}
                  >
                    {PILLAR_TITLE[p]}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {wide && pillarMix}
    </div>
  );
}

function HelixPending() {
  return (
    <div data-helix-pending className="flex size-full items-center justify-center text-[14px] text-fg-muted">
      Drawing your helix…
    </div>
  );
}
