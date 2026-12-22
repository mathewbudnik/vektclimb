// Pick one hold on a photo, for "Problems using a hold" in the filter sheet. Shows the photo with the live hold outlines; a tap picks a
// hold, and a button then sends it back. Keyboard: Select a hold, then the button. Game-free.
import type { PhotoSize, SprayHold } from '@vekt/shared';
import { useMemo, useState } from 'react';
import { pill } from '../design/pill';
import { TEXT_BUTTON } from '../lists/styles';
import { holdTapProps } from './HoldUse';
import { HoldLayer } from './HoldLayer';
import { PhotoViewer } from './PhotoViewer';
import * as copy from './browseCopy';
import { FOCUS_RING } from './chipStyle';
import { selectionOrder } from './holdEdits';
import { useHolds } from './useHolds';
import { GLASS_FILL_TAP, GLASS_TAP, sprayTextButton, useSprayGlass } from './glass';

const BTN = `${pill} px-4 ${FOCUS_RING}`;
const SELECT = `min-h-11 min-w-11 rounded-full border border-hair bg-bg px-3 ${FOCUS_RING}`;

/** What a screen reader hears after a hold is picked. */
export const pickerBody = (chosen: string | null): string => (chosen === null ? '' : copy.holdPicked);

export function HoldFilterPicker({ photo, url, onPick, onCancel }: { photo: { id: string; width: number; height: number }; url: string | null; onPick: (holdId: string) => void; onCancel: () => void }) {
  // Map-first: the title in 800, the hold list and Cancel glass pills, Show problems filled. Off: unchanged.
  const glass = useSprayGlass();
  const q = useHolds(photo.id, true, true);
  const [chosen, setChosen] = useState<string | null>(null);
  const [k, setK] = useState(1);
  const size = useMemo<PhotoSize>(() => ({ width: photo.width, height: photo.height }), [photo.width, photo.height]);
  const holds = useMemo<SprayHold[]>(() => q.data?.holds ?? [], [q.data]);
  const order = useMemo(() => selectionOrder(holds, size), [holds, size]);
  const tap = useMemo(() => holdTapProps(holds, size, setChosen), [holds, size]);
  const ratio = { aspectRatio: `${photo.width} / ${photo.height}`, maxHeight: '45dvh' };

  let view;
  if (q.data && holds.length === 0) view = <p className="px-1 py-2 text-[15px]">{copy.noHoldsOnPhoto}</p>;
  else if (q.isError || q.data === null)
    view = (
      <div className="flex flex-col items-start gap-1">
        <p role="alert" className="text-[15px]">Couldn't load the holds.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </div>
    );
  else if (!q.data) view = <p className="text-[15px] text-fg-muted" aria-busy="true">Loading the holds</p>;
  else if (!url) view = <div className="grid w-full place-items-center bg-tile text-[15px] text-fg-muted" style={ratio} aria-busy="true">Loading the photo</div>;
  else
    view = (
      <PhotoViewer
        photo={size}
        url={url}
        alt="Photo of the wall with the hold outlines"
        mode="edit"
        touch="none"
        wheel="always"
        help={copy.pickerHelp}
        findTarget={tap.findTarget}
        onIntent={tap.onIntent}
        onKey={tap.onKey}
        onSettle={(s) => setK(s.k)}
        className="w-full bg-tile"
        style={ratio}
      >
        <HoldLayer holds={holds} selected={null} point={null} preview={null} photo={size} k={k} styleOf={(id) => (id === chosen ? 'selected' : 'plain')} />
      </PhotoViewer>
    );

  return (
    <div data-hold-picker-body className="flex flex-col gap-3">
      <p className={glass ? 'text-[17px] font-[800]' : 'text-[17px] font-semibold'}>{copy.pickerTitle}</p>
      <p className="text-[15px] text-fg-muted">{copy.pickerHint}</p>
      {view}
      {holds.length > 0 && (
        <label className="flex items-center gap-2 text-[15px]">
          Select a hold
          <select data-hold-select value={chosen ?? ''} onChange={(e) => setChosen(e.target.value || null)} className={glass ? GLASS_TAP : SELECT}>
            <option value="">None</option>
            {order.map((id, i) => (
              <option key={id} value={id}>{`Hold ${i + 1}`}</option>
            ))}
          </select>
        </label>
      )}
      <p role="status" aria-live="polite" className="sr-only">{pickerBody(chosen)}</p>
      <div className="flex flex-wrap gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" data-pick-hold disabled={chosen === null} onClick={() => chosen && onPick(chosen)} className={glass ? GLASS_FILL_TAP : `${BTN} bg-fg text-bg`}>{copy.pickerShow}</button>
        <button type="button" onClick={onCancel} className={glass ? GLASS_TAP : BTN}>{copy.pickerCancel}</button>
      </div>
    </div>
  );
}
