// The gym's own foot rules, for its staff, on the wall page: add one, remove one. A problem that used a removed rule keeps its text.
import { SPRAY_FOOT_RULE_TEXT_MAX } from '@vekt/shared';
import { useEffect, useRef, useState } from 'react';
import { pill } from '../design/pill';
import { FIELD } from '../lists/styles';
import { presetAdd, presetError, presetInput, presetRemoveAsk, presetsBuiltIn, presetsHeading } from './browseCopy';
import { FOCUS_RING } from './chipStyle';
import { useFootRuleActions, useFootRules } from './useBrowse';

const BTN = `${pill} px-4 ${FOCUS_RING}`;

export function FootPresets({ wallId }: { wallId: string }) {
  const q = useFootRules(wallId);
  const actions = useFootRuleActions();
  const [label, setLabel] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useRef<HTMLDivElement>(null);
  // The confirm opens below the list, maybe behind the bottom nav: bring it into view and put focus on its button.
  useEffect(() => {
    if (asking === null) return;
    confirm.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    confirm.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [asking]);
  if (!q.data?.canEdit) return null;

  async function run(job: () => Promise<unknown>, then?: () => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await job();
      then?.();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const presets = q.data.presets;
  return (
    <section data-foot-presets aria-labelledby="foot-presets-h" className="flex flex-col gap-2 border-t border-hair px-4 pt-4 pb-24">
      <h2 id="foot-presets-h" className="text-[17px] font-semibold">{presetsHeading}</h2>
      <p className="text-[15px] text-fg-muted">{presetsBuiltIn}</p>
      {presets.length > 0 && (
        <ul className="flex flex-col">
          {presets.map((p) => (
            <li key={p.id} className="flex min-h-11 items-center justify-between gap-3 border-t border-hair first:border-t-0">
              <span className="min-w-0 truncate text-[16px]">{p.label}</span>
              <button type="button" aria-label={`Remove ${p.label}`} disabled={busy} onClick={() => setAsking(p.id)} className={BTN}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {asking !== null && (
        <div ref={confirm} role="alert" className="flex flex-col items-start gap-1 border-y border-hair py-2">
          <p className="text-[15px] leading-[1.4]">{presetRemoveAsk(presets.find((p) => p.id === asking)?.label ?? '')}</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => { const id = asking; setAsking(null); void run(() => actions.remove(id)); }} className={BTN}>Remove</button>
            <button type="button" onClick={() => setAsking(null)} className={BTN}>Cancel</button>
          </div>
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const text = label.trim();
          if (text !== '') void run(() => actions.add(wallId, text), () => setLabel(''));
        }}
      >
        <input type="text" aria-label={presetInput} placeholder={presetInput} value={label} maxLength={SPRAY_FOOT_RULE_TEXT_MAX} onChange={(e) => setLabel(e.target.value)} autoComplete="off" className={`${FIELD} min-h-11 min-w-0 flex-1 ${FOCUS_RING}`} />
        <button type="submit" disabled={busy || label.trim() === ''} className={BTN}>{presetAdd}</button>
      </form>
      {error !== null && <p role="alert" className="text-[15px]">{presetError(error)}</p>}
    </section>
  );
}
