// A wall photo with, for staff, the hold use heatmap on top: a toggle under the photo, then the legend, what a tapped hold says and a
// line for screen readers. Off, the photo is the wall page's own (it scrolls the page). On, taps pick holds, as the setter's hold step does.
import type { SprayHold } from '@vekt/shared';
import { useMemo, useState } from 'react';
import { TEXT_BUTTON } from '../lists/styles';
import { CHIP, FOCUS_RING } from './chipStyle';
import { selectionOrder } from './holdEdits';
import { HeatNumbers, HoldUseLegend, HoldUseReadout, HoldUseSummary, heatStyleOf, holdTapProps, holdUseTotals, countsOf, type RoleCounts } from './HoldUse';
import { HoldLayer } from './HoldLayer';
import { PhotoViewer } from './PhotoViewer';
import { heatError, heatLoading, heatTryAgain, hideHoldUse, showHoldUse } from './resetCopy';
import { useHolds } from './useHolds';
import { useHoldUse } from './useReset';
import { sprayTextButton } from './glass';

type Status = 'loading' | 'error' | 'ready';

/** The toggle and, while it is on, the loading or failure line or the legend, the readout and the summary. State comes in as props. */
export function HoldUseControls({
  on,
  onToggle,
  status,
  onRetry,
  counts,
  holdIds,
  picked,
  onShow,
  onPick,
}: {
  on: boolean;
  onToggle: () => void;
  status: Status;
  onRetry: () => void;
  counts: Map<string, RoleCounts>;
  holdIds: string[];
  picked: string | null;
  onShow?: (holdId: string) => void;
  /** Picks a hold from the list, for keyboard and screen reader use (a tap on the photo does the same). */
  onPick: (holdId: string | null) => void;
}) {
  const totals = holdUseTotals(counts, holdIds);
  return (
    <div data-hold-use className="flex flex-col gap-2 pt-2">
      <div className="px-4">
        <button type="button" aria-pressed={on} onClick={onToggle} className={sprayTextButton(CHIP)}>
          {on ? hideHoldUse : showHoldUse}
        </button>
      </div>
      {on && status === 'loading' && <p role="status" aria-busy="true" className="px-4 text-[15px] text-fg-muted">{heatLoading}</p>}
      {on && status === 'error' && (
        <div className="flex flex-col items-start px-4">
          <p role="alert" className="text-[15px]">{heatError}</p>
          <button type="button" onClick={onRetry} className={sprayTextButton(`${TEXT_BUTTON} -ml-2`)}>{heatTryAgain}</button>
        </div>
      )}
      {on && status === 'ready' && (
        <>
          <HoldUseLegend />
          {holdIds.length > 0 && (
            <label className="flex items-center gap-2 px-4 text-[15px]">
              Select a hold
              <select data-hold-select value={picked ?? ''} onChange={(e) => onPick(e.target.value || null)} className={sprayTextButton(`min-h-11 min-w-11 rounded-full border border-hair bg-bg px-3 ${FOCUS_RING}`)}>
                <option value="">None</option>
                {holdIds.map((id, i) => (
                  <option key={id} value={id}>{`Hold ${i + 1}`}</option>
                ))}
              </select>
            </label>
          )}
          <HoldUseReadout hold={picked} use={counts} onShow={onShow} />
          <HoldUseSummary {...totals} />
        </>
      )}
    </div>
  );
}

export function HoldUsePhoto({
  photo,
  url,
  alt,
  staff,
  onShowProblems,
}: {
  photo: { id: string; width: number; height: number };
  url: string;
  alt: string;
  /** Staff of the gym get the heatmap. */
  staff: boolean;
  onShowProblems?: (holdId: string) => void;
}) {
  const [on, setOn] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [k, setK] = useState(1);
  const [picked, setPicked] = useState<string | null>(null);
  const live = staff && on;
  const holdsQ = useHolds(photo.id, live, true);
  const useQ = useHoldUse(photo.id, live);
  const holds = useMemo<SprayHold[]>(() => holdsQ.data?.holds ?? [], [holdsQ.data]);
  const counts = useMemo(() => (useQ.data ? countsOf(useQ.data) : new Map<string, RoleCounts>()), [useQ.data]);
  const ready = holdsQ.data != null && useQ.data != null;
  const failed = holdsQ.isError || useQ.isError || holdsQ.data === null || useQ.data === null;
  const size = useMemo(() => ({ width: photo.width, height: photo.height }), [photo.width, photo.height]);
  const order = useMemo(() => selectionOrder(holds, size), [holds, size]);
  const tap = useMemo(() => holdTapProps(holds, size, setPicked), [holds, size]);
  const heat = live && ready;

  return (
    <>
      <PhotoViewer
        photo={photo}
        url={url}
        alt={alt}
        mode={heat ? 'edit' : 'view'}
        wheel={heat ? 'always' : 'gated'}
        touch={heat || zoomed ? 'none' : 'pan-y'}
        help={heat ? 'Pinch or use the zoom buttons to zoom. Drag to move around. Tap a hold to see how many problems use it.' : undefined}
        findTarget={heat ? tap.findTarget : undefined}
        onIntent={heat ? tap.onIntent : undefined}
        onKey={heat ? tap.onKey : undefined}
        onSettle={(v) => {
          setZoomed(v.zoomed);
          setK(v.k);
        }}
        className="w-full bg-tile"
        style={{ aspectRatio: `${photo.width} / ${photo.height}`, maxHeight: '70dvh' }}
      >
        {heat && (
          <>
            <HoldLayer holds={holds} selected={null} point={null} preview={null} photo={size} k={k} styleOf={heatStyleOf(counts)} />
            <HeatNumbers holds={holds} counts={counts} photo={size} k={k} />
          </>
        )}
      </PhotoViewer>
      {staff && (
        <HoldUseControls
          on={on}
          onToggle={() => {
            setOn(!on);
            setPicked(null);
          }}
          status={ready ? 'ready' : failed ? 'error' : 'loading'}
          onRetry={() => {
            void holdsQ.refetch();
            void useQ.refetch();
          }}
          counts={counts}
          holdIds={order}
          picked={picked}
          onPick={setPicked}
          onShow={onShowProblems}
        />
      )}
    </>
  );
}
