// Round 3, track R: strip every route on the picked anchors (Plastic's strip by anchors), with the same guard rules as
// strip by colour. Asks once before it strips.
import { useState } from 'react';
import { pill } from '../../design/pill';
import { SetterError } from '../api';
import { stripAnchors } from '../apiRopes';
import { AnchorPicker } from './AnchorPicker';

type Props = { setId: string; anchors: number[]; counts: Record<number, number>; onDone: () => void };

export function StripByAnchor({ setId, anchors, counts, onDone }: Props) {
  const [picked, setPicked] = useState<number[]>([]);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const routes = picked.reduce((s, a) => s + (counts[a] ?? 0), 0);
  const strip = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await stripAnchors(setId, picked);
      setNote(r.wallStripped ? 'Stripped. The wall has nothing left up.' : `Stripped ${r.stripped} ${r.stripped === 1 ? 'route' : 'routes'}.`);
      setPicked([]);
      setSure(false);
      onDone();
    } catch (e) {
      setNote(e instanceof SetterError && e.code === 'not_yours' ? `${e.holder ?? 'Someone'} holds one of those routes.` : 'That didn’t strip. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="Strip by anchor" className="flex flex-col gap-2">
      <h3 className="text-[15px] font-semibold">Strip by anchor</h3>
      <AnchorPicker anchors={anchors} picked={picked} counts={counts} disabled={busy} onChange={(p) => { setPicked(p); setSure(false); }} />
      {picked.length > 0 &&
        (sure ? (
          <div className="flex flex-wrap items-center gap-2" role="alert">
            <p className="text-[15px]">Strip {routes} {routes === 1 ? 'route' : 'routes'} from the map?</p>
            <button type="button" className={pill} disabled={busy} onClick={() => void strip()}>Strip</button>
            <button type="button" className="min-h-11 px-2 text-[15px] font-semibold text-fg-muted" onClick={() => setSure(false)}>Cancel</button>
          </div>
        ) : (
          <button type="button" className={`${pill} self-start`} disabled={busy || routes === 0} onClick={() => setSure(true)}>
            Strip {routes} {routes === 1 ? 'route' : 'routes'} on {picked.length === 1 ? `anchor ${picked[0]}` : `${picked.length} anchors`}
          </button>
        ))}
      {note && <p className="text-[15px] text-fg-muted" role="status">{note}</p>}
    </section>
  );
}
