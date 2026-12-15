// Round 3, track R: a route's anchor and lead-only flag, in the entry sheet and the climb editor. Shows nothing on a
// boulder wall. Each change saves at once (PUT /climbs/:id/route); the anchor defaults to the one its place sits on.
import { useState } from 'react';
import { anchorOfPlace, gradeLabelOf, type SetterClimb } from '@vekt/shared';
import { SetterError } from '../api';
import { layoutFor, saveRoute, useSetterRopes } from '../apiRopes';
import { select, switchInput } from '../fields';

type Props = { slug: string; wallId: string; climb: SetterClimb; readOnly: boolean; onSaved: () => void };

export function RouteFields({ slug, wallId, climb, readOnly, onSaved }: Props) {
  const ropes = useSetterRopes(slug);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wall = ropes.data?.walls.find((w) => w.id === wallId);
  if (!wall || wall.kind !== 'rope') return null;
  const layout = layoutFor(ropes.data, wallId);
  const facts = ropes.data?.climbs[climb.id] ?? { anchor: null, leadOnly: false };
  const fromPlace = layout && climb.stretch != null && climb.pos != null ? anchorOfPlace(layout, climb.stretch * wall.stretchSize + climb.pos) : null;
  const anchors = layout ? Array.from({ length: layout.end - layout.start + 1 }, (_, i) => layout.start + i) : [];

  const save = async (anchor: number | null, leadOnly: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await saveRoute(climb.id, { anchor, leadOnly });
      await ropes.refetch();
      onSaved();
    } catch (e) {
      setError(e instanceof SetterError && e.code === 'not_yours' ? `${e.holder ?? 'Someone'} holds this route.` : 'That didn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  // The stored anchor, unless it is just the one its place gives (then the menu shows "from its place").
  const own = facts.anchor != null && facts.anchor !== fromPlace ? facts.anchor : null;

  return (
    <fieldset className="flex flex-col gap-3" aria-label="Route">
      <legend className="pb-1 text-[15px] font-semibold">Route · {gradeLabelOf(climb.grade, 'rope')}</legend>
      {readOnly ? (
        <p className="text-[15px]">
          {facts.anchor == null ? 'No anchor' : `Anchor ${facts.anchor}`} · {facts.leadOnly ? 'Lead only' : 'Lead or top rope'}
        </p>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-[15px] font-semibold">
            Anchor
            {anchors.length === 0 ? (
              <span className="text-[15px] font-normal text-fg-muted">This wall has no anchors yet. A head setter sets them on the wall screen.</span>
            ) : (
              <select className={select} disabled={busy} value={own ?? ''} onChange={(e) => void save(e.target.value === '' ? null : Number(e.target.value), facts.leadOnly)}>
                <option value="">{fromPlace != null ? `From its place (anchor ${fromPlace})` : 'Not set'}</option>
                {anchors.map((a) => (
                  <option key={a} value={a}>Anchor {a}</option>
                ))}
              </select>
            )}
          </label>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-[15px] font-semibold">
            Lead only
            <input type="checkbox" role="switch" className={switchInput} disabled={busy} checked={facts.leadOnly} onChange={(e) => void save(own, e.target.checked)} />
          </label>
        </>
      )}
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </fieldset>
  );
}
