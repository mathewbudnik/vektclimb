// Settings → Notifications: push on this device, which pushes you want, and quiet hours.
import type { PushPrefs } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { ME_KEY } from '../session';
import { postPushPrefs } from './api';
import { InstallSteps } from './InstallSteps';
import { usePush } from './usePush';
import { PARKED } from '../parked';

export const KINDS: { key: keyof PushPrefs; label: string }[] = [
  { key: 'wallTaken', label: 'Someone takes my wall' },
  { key: 'newSet', label: 'New sets at my gyms, and bounties' },
  { key: 'league', label: 'Week ends: league and bounties' },
  { key: 'crewSend', label: 'A crewmate sends' },
  { key: 'quiet', label: 'Quiet hours (10pm to 8am)' },
];

export const SOCIAL_KINDS: { key: keyof PushPrefs; label: string }[] = [
  { key: 'comment', label: 'Comments on my sessions' },
  { key: 'reply', label: 'Comments after mine' },
  { key: 'respect', label: 'Respect I get' },
  { key: 'follow', label: 'New followers' },
  { key: 'friendGrade', label: 'Someone I follow sends a new grade' },
];

const note = 'text-[15px] leading-[1.4] text-fg-muted';

/** The Settings switch look. `on: null` is "not known yet": the knob sits in the middle. A disabled switch keeps focus (aria-disabled) and ignores taps. */
export function Switch({ label, on, disabled, onToggle }: { label: string; on: boolean | null; disabled: boolean; onToggle: () => void }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <span id={id} className="text-[15px]">
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on === true}
        aria-busy={on === null || undefined}
        aria-labelledby={id}
        aria-disabled={disabled || on === null || undefined}
        onClick={() => {
          if (!disabled && on !== null) onToggle();
        }}
        className={`vekt-press relative h-7 w-12 shrink-0 rounded-full transition-colors after:absolute after:-inset-x-1 after:-inset-y-2 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg aria-disabled:opacity-50 ${on ? 'bg-mark' : 'bg-hair-strong'}`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform ${on ? 'translate-x-5' : on === null ? 'translate-x-2.5' : ''}`}
        />
      </button>
    </div>
  );
}

export function NotificationSettings({ prefs: initial }: { prefs: PushPrefs }) {
  const push = usePush();
  const qc = useQueryClient();
  const [prefs, setPrefs] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const on = push.state === 'on';

  let top: ReactNode;
  if (push.state === 'off') top = <p className={note}>Notifications aren&apos;t switched on for VEKT yet.</p>;
  else if (push.state === 'install-needed') top = <InstallSteps />;
  else if (push.state === 'denied') top = <p className={note}>Notifications are blocked for VEKT. Allow them in your phone or browser settings.</p>;
  else if (push.state === 'unsupported') top = <p className={note}>This browser can&apos;t show notifications.</p>;
  else {
    top = (
      <>
        <Switch label="Push notifications" on={push.checked ? on : null} disabled={push.busy} onToggle={() => void toggleMaster()} />
        {on && KINDS.map(({ key, label }) => <Switch key={key} label={label} on={prefs[key]} disabled={saving} onToggle={() => void toggleKind(key)} />)}
      </>
    );
  }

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

  return (
    <div className="flex flex-col gap-1">
      {top}
      <h3 className="mt-3 text-[15px] font-semibold">From other climbers</h3>
      <p className={note}>{on ? 'These also hide them from your inbox.' : 'These switches hide them from your inbox.'}</p>
      {SOCIAL_KINDS.filter((k) => !(k.key === 'respect' && PARKED.feed)).map(({ key, label }) => (
        <Switch key={key} label={label} on={prefs[key]} disabled={saving} onToggle={() => void toggleKind(key)} />
      ))}
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {error}
      </p>
    </div>
  );
}
