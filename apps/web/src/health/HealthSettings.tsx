// Settings → Apple Health (spec 2026-12-06-apple-health-design §5). In the app only; the web renders nothing.
// The HealthKit sheet appears only when the climber turns this on, never at launch.
import { useEffect, useState } from 'react';
import { isNative } from '../native/platform';
import { SheetRows } from '../design/sheetKit';
import { Switch } from '../push/NotificationSettings';
import { GroupNote, SwitchRow } from '../settings/rows';
import type { HealthStatus } from './bridge';

const note = 'text-[15px] leading-[1.4] text-fg-muted';

export const HEALTH_NOTE = 'Each gym session goes into Health as a climbing workout with its start and end. Your heart rate from Health shows on your session pages. It stays on this phone.';
export const HEALTH_DENIED = 'Health access is off for VEKT. Turn it on in Settings: Privacy & Security, Health, VEKT.';

/** `on: null` while loading. */
export function HealthSwitchView({ status, on, busy, onToggle }: { status: HealthStatus | null; on: boolean | null; busy: boolean; onToggle: () => void }) {
  if (status === 'unavailable') return null;
  return (
    <div data-health-settings className="flex flex-col gap-1">
      <Switch label="Save sessions to Apple Health" on={status === null ? null : on} disabled={busy} onToggle={onToggle} />
      <p className={note}>{status === 'denied' ? HEALTH_DENIED : HEALTH_NOTE}</p>
    </div>
  );
}

/** The switch in the Settings sheet: the sheet kit's switch row, the note under it. Nothing where there is no Health. */
export function HealthRowsView({ status, on, busy, onToggle }: { status: HealthStatus | null; on: boolean | null; busy: boolean; onToggle: () => void }) {
  if (status === 'unavailable') return null;
  return (
    <div data-health-settings>
      <SheetRows>
        <SwitchRow label="Save sessions to Apple Health" on={status === null ? null : on} busy={busy} onToggle={onToggle} data="health" />
      </SheetRows>
      <GroupNote>{status === 'denied' ? HEALTH_DENIED : HEALTH_NOTE}</GroupNote>
    </div>
  );
}

/** The Settings page's section (with the switch off). */
export function HealthSettings() {
  const h = useHealthSwitch();
  return <HealthSwitchView status={h.status} on={h.on} busy={h.busy} onToggle={h.toggle} />;
}

/** The Settings sheet's page (map-first). */
export function HealthRows() {
  const h = useHealthSwitch();
  return <HealthRowsView status={h.status} on={h.on} busy={h.busy} onToggle={h.toggle} />;
}

/** Whether sessions go to Health: read from the phone, and the toggle that asks for access the first time. */
function useHealthSwitch() {
  const [status, setStatus] = useState<HealthStatus | null>(isNative() ? null : 'unavailable');
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isNative()) return;
    let live = true;
    void (async () => {
      const [{ healthStatus }, { readLedger }] = await Promise.all([import('./bridge'), import('./ledger')]);
      const [s, l] = await Promise.all([healthStatus(), readLedger()]);
      if (!live) return;
      setStatus(s);
      setOn(l.on && s === 'authorized');
    })();
    return () => {
      live = false;
    };
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      const { setHealthOn } = await import('./sync');
      const s = await setHealthOn(!on);
      setStatus(s);
      setOn(!on && s === 'authorized');
    } catch {
      // the sheet failed to open: leave the switch as it was
    } finally {
      setBusy(false);
    }
  };

  return { status, on, busy, toggle: () => void toggle() };
}
