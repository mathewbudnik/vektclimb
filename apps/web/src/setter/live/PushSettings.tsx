// Push for setters: turn this phone or browser on or off, and pick which notices it buzzes for. The inbox gets every
// notice either way. Uses the same service worker and keys as climber push, but its own server list, keyed by account;
// turning setter push off here never touches the climber subscription.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { NOTICE_KINDS, NOTICE_KIND_LABELS, type NoticeKind, type SetterPushSettings } from '@vekt/shared';
import { isNative } from '../../native/platform';
import { pushSupport, readPushEnv, type PushState } from '../../push/support';
import { LIVE_KEYS, dropSubscription, saveNativeToken, savePushOff, saveSubscription, usePushSettings } from '../apiLive';
import { Btn, Rows, caption, switchInput } from '../fields';
import { Sheet } from '../Sheet';

const bytes = (b64url: string): Uint8Array<ArrayBuffer> => {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
};

/** This browser's push subscription, if it has one. */
async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Asks, subscribes with the server's key (the same one climber push uses) and saves it for this setter. */
async function turnOnWeb(key: string): Promise<SetterPushSettings | null> {
  if ((await Notification.requestPermission()) !== 'granted') return null;
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
  const { endpoint, keys } = sub.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('subscription has no keys');
  return saveSubscription(endpoint, { p256dh: keys.p256dh, auth: keys.auth });
}

/** The APNs token setter push was turned on with on this phone, so turning it off can name it. Its own key: climber push keeps its own. */
const TOKEN_KEY = 'vekt.setterPushToken';
const savedToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};
const saveToken = (token: string | null) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage blocked: turning off registers again to learn the token
  }
};

/** Registers with APNs and resolves this phone's token; both listeners are removed after. */
async function registerToken(): Promise<string> {
  const { PushNotifications: push } = await import('@capacitor/push-notifications');
  const handles: { remove(): Promise<void> }[] = [];
  try {
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('apns registration timed out')), 10_000);
      const done = (fn: () => void) => (clearTimeout(timer), fn());
      void (async () => {
        handles.push(await push.addListener('registration', (t) => done(() => resolve(t.value))));
        handles.push(await push.addListener('registrationError', (e) => done(() => reject(new Error(e.error)))));
        await push.register();
      })().catch((err) => done(() => reject(err)));
    });
  } finally {
    for (const h of handles) void h.remove().catch(() => {});
  }
}

/** In the iOS app: asks iOS, registers with APNs and saves the token for this setter. */
export async function turnOnNative(): Promise<SetterPushSettings | null> {
  const { PushNotifications: push } = await import('@capacitor/push-notifications');
  if ((await push.requestPermissions()).receive !== 'granted') return null;
  const token = await registerToken();
  const next = await saveNativeToken(token);
  saveToken(token);
  return next;
}

/** In the iOS app: takes this phone's token off this setter's list. The APNs registration stays, for climber push. With no token kept
 *  and iOS no longer giving one (notifications turned off in Settings), every phone of this setter's comes off the list instead. */
export async function turnOffNative(): Promise<SetterPushSettings> {
  const token = savedToken() ?? (await registerToken().catch(() => null));
  const next = await dropSubscription(token ? { token } : { allNative: true });
  saveToken(null);
  return next;
}

/** What the sheet says about this device, from what the browser allows and whether this setter's list has it. */
export function deviceLine(state: PushState | 'native', on: boolean): string {
  if (on) return 'Push is on for this device.';
  if (state === 'install-needed') return 'On an iPhone, push only works once VEKT is on your Home Screen.';
  if (state === 'denied') return 'This browser has notifications blocked for VEKT. Allow them in its site settings, then come back.';
  if (state === 'unsupported') return 'This browser can’t get push. The bell still shows every notice.';
  return 'Push is off for this device.';
}

export function PushSettings({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const settings = usePushSettings();
  const [state, setState] = useState<PushState | 'native'>('ready');
  const [here, setHere] = useState<string | null>(null); // this browser's endpoint, when setter push is on for it
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (isNative()) return setState('native');
    setState(pushSupport(readPushEnv()));
    void currentSubscription().then((s) => setHere(s?.endpoint ?? null));
  }, []);

  const put = (s: SetterPushSettings | null) => s && qc.setQueryData(LIVE_KEYS.push, s);
  const s = settings.data;
  // The server keeps a list, not which device asked: a subscription on this browser counts as on while the list has any.
  const on = state === 'native' ? (s?.devices ?? 0) > 0 : here !== null && (s?.devices ?? 0) > 0;
  const act = async (run: () => Promise<unknown>) => {
    setBusy(true);
    setProblem(null);
    try {
      await run();
    } catch {
      setProblem('That didn’t go through. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const turnOn = () =>
    act(async () => {
      const next = state === 'native' ? await turnOnNative() : s?.webKey ? await turnOnWeb(s.webKey) : null;
      if (!next) return setProblem(s?.webKey || state === 'native' ? 'Notifications weren’t allowed.' : 'Push isn’t set up on this server yet.');
      put(next);
      setHere((await currentSubscription())?.endpoint ?? (state === 'native' ? 'native' : null));
    });
  const turnOff = () =>
    act(async () => {
      put(state === 'native' ? await turnOffNative() : await dropSubscription(here ? { endpoint: here } : {}));
      setHere(null);
    });
  const toggle = (kind: NoticeKind) =>
    act(async () => {
      const off = s!.off.includes(kind) ? s!.off.filter((k) => k !== kind) : [...s!.off, kind];
      put(await savePushOff(off));
    });

  return (
    <Sheet
      label="Push settings"
      onClose={onClose}
    >
      <h2 className="type-title">Push settings</h2>
      <p className="text-[15px]">{deviceLine(state, on)}</p>
      {problem && <p className="text-[15px] text-ink-vermilion-text" role="alert">{problem}</p>}
      {state !== 'unsupported' && state !== 'install-needed' && state !== 'denied' && (
        <Btn kind={on ? 'glass' : 'fill'} className="self-start" disabled={busy || settings.isPending} onClick={() => void (on ? turnOff() : turnOn())}>
          {on ? 'Turn off on this device' : 'Turn on push'}
        </Btn>
      )}
      <section aria-label="On an iPhone" className="flex flex-col gap-1 rounded-[14px] bg-white/[0.06] p-4">
        <h3 className="text-[15px] font-semibold">On an iPhone</h3>
        <ol className="list-decimal pl-5 text-[15px]">
          <li>Open this page in Safari.</li>
          <li>Tap Share, then Add to Home Screen.</li>
          <li>Open VEKT from the Home Screen, sign in, and turn push on here.</li>
        </ol>
        <p className="text-[13px] text-fg-muted">iPhones only send web push to apps on the Home Screen. The bell works either way.</p>
      </section>
      {s && (
        <fieldset className="flex flex-col">
          <legend className={`px-1 pb-2 ${caption}`}>Buzz me for</legend>
          <Rows>
            {NOTICE_KINDS.map((k) => (
              <label key={k} className="flex min-h-[50px] cursor-pointer items-center justify-between gap-3 px-4 text-[16px]">
                {NOTICE_KIND_LABELS[k]}
                <input type="checkbox" role="switch" className={switchInput} checked={!s.off.includes(k)} disabled={busy} onChange={() => void toggle(k)} />
              </label>
            ))}
          </Rows>
        </fieldset>
      )}
    </Sheet>
  );
}
