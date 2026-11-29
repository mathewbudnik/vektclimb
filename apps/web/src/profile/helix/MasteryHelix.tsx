// Mastery Helix hero + expandable full-screen inspect stage, styled to match Map & Divisions:
// - Clean typographic hierarchy (no boxy badges around numbers or metadata)
// - Rounded VEKT pill toggles for All / Terrain / Holds / Movement spotlight filtering
// - Depth 1 inline Orbit -> Depth 2 full-screen Inspect -> Depth 3 Strava-style NodeSheet.
import { useReducedMotion } from 'motion/react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef } from 'react';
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
  type HelixMastery,
} from './model';
import { useHelixNav } from './useHelixNav';
import { useWideScreen } from './useWideScreen';

const LazyHelixCanvas = lazy(() => import('./HelixCanvas').then((m) => ({ default: m.HelixCanvas })));

export function MasteryHelix({ mastery }: { mastery: HelixMastery }) {
  const reduced = useReducedMotion() ?? false;
  const controls = useHelixNav(mastery);
  const wide = useWideScreen();
  const { nav, enterInspect, focusRungAt, syncFocusRung, openNode, back } = controls;
  const overlayRef = useRef<OverlayHandle>(null);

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

  // Lock page scroll while the full-screen stage is open; restore it on close or unmount.
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [expanded]);

  const rungLabel = RUNG_SPECS[nav.focusRung]?.label ?? 'V4';
  const inspectTitle = selectedNode
    ? selectedNode.name
    : nav.focusPillar
      ? `${PILLAR_TITLE[nav.focusPillar]} · ${rungLabel}`
      : `All styles · ${rungLabel}`;

  return (
    <div data-mastery-helix data-depth={nav.depth} className="flex min-w-0 flex-col gap-3">
      {/* Clean typographic header (matches Divisions header: bold title left, muted count right, zero boxes) */}
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2 data-helix-archetype className="truncate text-[20px] leading-tight font-bold">
            {metrics.archetype}
          </h2>
          <p className="mt-0.5 text-[14px] text-fg-muted tabular-nums">
            Level {metrics.overallLevel} · {metrics.masteredCount} mastered
          </p>
        </div>
        {/* Counts only sends of climbs with a style, so "0 sends" after real sends read as lost climbs. */}
        <span data-helix-sends className="shrink-0 text-[15px] text-fg-muted tabular-nums">
          {metrics.totalSends === 0 ? 'No styles yet' : `${metrics.totalSends} ${metrics.totalSends === 1 ? 'send' : 'sends'}`}
        </span>
      </div>

      {/* Stage container: seamless on paper in Orbit, cleanly expands above TabBar in Inspect/Node */}
      <div
        data-helix-stage
        className={
          expanded
            ? 'fixed inset-x-0 top-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex flex-col bg-bg lg:top-0 lg:right-0 lg:bottom-0 lg:left-[240px]'
            : 'relative -mx-4 flex h-[390px] flex-col border-y border-hair bg-bg lg:mx-0 lg:h-[500px] lg:border-y lg:border-hair'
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
            <span className="text-[13px] text-fg-muted">
              {nav.depth === 'inspect' ? 'Drag to rotate · Tap style' : PILLAR_TITLE[selectedNode?.pillar ?? 'terrain']}
            </span>
          </div>
        )}

        <div className="relative min-h-0 flex-1 overflow-hidden">
          {wide ? (
            <div data-helix-renderer="3d" className="size-full">
              <Suspense
                fallback={
                  <div className="flex size-full items-center justify-center text-[14px] text-fg-muted">
                    Drawing your helix…
                  </div>
                }
              >
                <LazyHelixCanvas
                  mastery={mastery}
                  controls={controls}
                  reduced={reduced}
                  onProject={handleProject}
                  onRungFocus={handleRungFocus}
                />
              </Suspense>
            </div>
          ) : (
            <HelixFlat
              mastery={mastery}
              controls={controls}
              reduced={reduced}
              onProject={handleProject}
              onRungFocus={handleRungFocus}
            />
          )}

          <HelixOverlay
            ref={overlayRef}
            mastery={mastery}
            nav={nav}
            onInspect={() => enterInspect()}
            onSelectNode={openNode}
            onScrubRung={(rung) => focusRungAt(rung)}
          />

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
          <div className="flex shrink-0 justify-center border-t border-hair bg-bg px-3 py-2">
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
                className={`vekt-press min-h-9 rounded-full px-2 transition-colors ${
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
                    className={`vekt-press min-h-9 rounded-full px-2 transition-colors ${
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

      {/* Depth 1 pillar summary: thin proportion line + Map-style rounded pills */}
      <div className="flex flex-col gap-2.5 pt-1">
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

        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Inspect pillar">
          {PILLAR_IDS.map((p) => {
            const pct = metrics.totalSends === 0 ? 0 : Math.round(metrics.pillarShare[p] * 100);
            return (
              <button
                key={p}
                type="button"
                data-pillar-pill={p}
                onClick={() => enterInspect({ pillar: p })}
                className="vekt-press inline-flex min-h-10 min-w-0 items-center justify-center gap-1 rounded-full border border-hair-strong bg-bg px-1.5 text-[11px] font-semibold whitespace-nowrap hover:border-fg sm:gap-1.5 sm:px-3 sm:text-[13px]"
              >
                <span
                  className="size-2 shrink-0 rounded-full ring-1 ring-ink/25"
                  style={{ background: PILLAR_UI_COLOR[p] }}
                  aria-hidden="true"
                />
                <span>{PILLAR_TITLE[p]}</span>
                <span className="font-normal text-fg-muted tabular-nums">{pct}%</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
