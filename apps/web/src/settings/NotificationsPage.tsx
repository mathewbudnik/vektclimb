// Settings sheet, Notifications: push on this device, which pushes you want, and quiet hours. The same saves as the
// Settings page's section (push/NotificationSettings.tsx), as switch rows. Crews and divisions are parked, so their two
// switches (a crewmate sends; the week's league result) are not offered here.
import { useQueryClient } from '@tanstack/react-query';
import type { PushPrefs } from '@vekt/shared';
import { useState } from 'react';
import { SheetRows } from '../design/sheetKit';
import { PARKED } from '../parked';
import { postPushPrefs } from '../push/api';
import { InstallSteps } from '../push/InstallSteps';
import { KINDS, SOCIAL_KINDS } from '../push/NotificationSettings';
import type { PushState } from '../push/support';
import { usePush } from '../push/usePush';
import { ME_KEY } from '../session';
import { GroupLabel, GroupNote, SwitchRow } from './rows';

/** The game's switches a climber can still use: a parked feature's push is not offered. */
export const gameKinds = (parked: { crews: boolean; divisions: boolean } = PARKED) =>
  KINDS.filter((k) => !(k.key === 'crewSend' && parked.crews) && !(k.key === 'league' && parked.divisions));

/** The Notifications row's value on the root page. */
export const pushSummary = (state: PushState): string => (state === 'on' ? 'On' : 'Off');

/** What to say instead of the switch when this device can't take pushes (null: show the switch). */
export function pushBlocker(state: PushState): string | null {
  if (state === 'off') return 'Notifications aren’t switched on for VEKT yet.';
  if (state === 'denied') return 'Notifications are blocked for VEKT. Allow them in your phone or browser settings.';
  if (state === 'unsupported') return 'This browser can’t show notifications.';
  return null;
}

export function NotificationsPage({ prefs: initial }: { prefs: PushPrefs }) {
  const push = usePush();
  const qc = useQueryClient();
  const [prefs, setPrefs] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const on = push.state === 'on';

  async function toggleMaster() {
    setError('');
    try {
      await (on ? push.disable() : push.enable());
    } catch {
      setError(on ? "Couldn't turn off notifications. Try again." : "Couldn't turn on notifications. Try again.");
    }
  }

  async function toggleKind(key: keyof PushPrefs) {
    const before = prefs;
    setPrefs({ ...prefs, [key]: !prefs[key] }); // optimistic
    setSaving(true);
    setError('');
    try {
      setPrefs(await postPushPrefs({ [key]: !before[key] }));
      await qc.invalidateQueries({ queryKey: ME_KEY });
    } catch {
      setPrefs(before);
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const blocker = pushBlocker(push.state);
  return (
    <div data-notification-settings>
      <GroupLabel>This device</GroupLabel>
      {push.state === 'install-needed' ? (
        <div className="mx-4 mt-5 rounded-[14px] bg-white/[0.06] px-4 py-3 text-[15px]">
          <InstallSteps />
        </div>
      ) : blocker ? (
        <SheetRows>
          <p className="px-4 py-3 text-[15px] leading-[1.4] text-[#C9C8CE]">{blocker}</p>
        </SheetRows>
      ) : (
        <SheetRows>
          <SwitchRow label="Push notifications" on={push.checked ? on : null} busy={push.busy} onToggle={() => void toggleMaster()} />
        </SheetRows>
      )}
      {on && (
        <>
          <GroupLabel>From the game</GroupLabel>
          <SheetRows>
            {gameKinds().map(({ key, label }) => (
              <SwitchRow key={key} label={label} on={prefs[key]} busy={saving} onToggle={() => void toggleKind(key)} />
            ))}
          </SheetRows>
        </>
      )}
      <GroupLabel>From other climbers</GroupLabel>
      <SheetRows>
        {SOCIAL_KINDS.filter((k) => !(k.key === 'respect' && PARKED.feed)).map(({ key, label }) => (
          <SwitchRow key={key} label={label} on={prefs[key]} busy={saving} onToggle={() => void toggleKind(key)} />
        ))}
      </SheetRows>
      <GroupNote>{on ? 'These also hide them from your inbox.' : 'These switches hide them from your inbox.'}</GroupNote>
      <GroupNote alert>{error}</GroupNote>
    </div>
  );
}
