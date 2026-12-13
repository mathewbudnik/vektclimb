// Settings: change your display name, manage your crew and who you follow, hide your name from strangers, choose your pushes,
// download everything VEKT stores about you, or delete it.
import { Link, useRouter } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { CREW_KEY } from '../crew/useCrew';
import { BrandMark } from '../design/BrandMark';
import { Frame } from '../design/Frame';
import { pill } from '../design/pill';
import { ACCENTS, useAccent } from '../design/accent';
import { useThemeMode, type ThemeMode } from '../design/themeMode';
import { usePetalSide, type PetalSide } from '../map/hold/petalSide';
import { RemixIcon } from '../design/remixIcons';
import { INBOX_KEY } from '../inbox/useInbox';
import { CONTACT } from '../legal/copy';
import { openInBrowser } from '../native/feel';
import { HealthSettings } from '../health/HealthSettings';
import { isNative } from '../native/platform';
import { NotificationSettings } from '../push/NotificationSettings';
import { BodySizeForm } from '../settings/BodySize';
import { CrewSettings } from '../settings/CrewSettings';
import { FollowingSettings } from '../settings/FollowingSettings';
import { climberKey } from '../climber/api';
import { cappedNote, downloadErrorLine } from '../safety/exportFile';
import { BLOCKS_KEY, IMPORTS_KEY, commitImport, downloadMyClimbsCsv, downloadMyData, fetchBlocks, fetchImports, postPrivacy, postPrivateAccount, previewImport, removeImport, unblockPlayer } from '../safety/api';
import { ImportCsvView, type ImportPhase } from '../safety/ImportCsvView';
import { importErrorLine } from '../safety/importCopy';
import { PROGRESS_KEY } from '../profile/progress/useProgress';
import { SESSIONS_KEY } from '../sessions/useSessions';
import { ApiError, saveProfile, useMe, useRefreshMe } from '../session';
import { LEAGUE_KEY } from '../stack/useLeague';
import { Lede } from './Stage';

const NAME_RULE = '2–24 characters: letters, numbers, spaces, . _ -. Keep it clean.';
const input =
  'h-12 w-full rounded-none border-0 border-b border-hair-strong bg-transparent px-0 text-[17px] text-fg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';
export const action =
  'vekt-press inline-flex min-h-11 items-center self-start text-[15px] font-medium text-yours disabled:opacity-50';
/** A plain row link, split by hairlines. */
const rowLink = 'vekt-press flex min-h-14 items-center border-t border-hair text-[15px] first:border-t-0';

export function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => (window.history.length > 1 ? router.history.back() : void router.navigate({ to: '/' }))}
      className="vekt-press grid size-11 place-items-center"
    >
      <RemixIcon className="size-6" name="arrowLeft" />
    </button>
  );
}

function NameForm({ initialName, birthYear }: { initialName: string; birthYear: number }) {
  const refresh = useRefreshMe();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await saveProfile(name, birthYear);
      await refresh();
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof ApiError && err.field === 'displayName'
          ? NAME_RULE
          : err instanceof ApiError && err.code === 'suspended'
            ? 'You can’t change your name right now.'
            : 'Couldn’t save. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Display name" className="flex max-w-[420px] flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="text-[14px] text-fg-muted">Display name</span>
        <input
          className={input}
          autoComplete="nickname"
          required
          minLength={2}
          maxLength={24}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
          aria-invalid={Boolean(error)}
        />
      </label>
      <p role="alert" data-name-status className="min-h-5 text-[15px] font-medium">
        {error || (saved ? 'Saved' : '')}
      </p>
      <button type="submit" disabled={busy} className="vekt-cta self-start text-[15px]">
        Save
      </button>
    </form>
  );
}

/** One optimistic privacy switch: a label, a note under it, and a line for a failed save. */
function PrivacySwitch({ id, label, note, value, save }: { id: string; label: string; note: string; value: boolean; save: (on: boolean) => Promise<void> }) {
  const refresh = useRefreshMe();
  const [on, setOn] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function toggle() {
    const next = !on;
    setOn(next); // optimistic
    setBusy(true);
    setError('');
    try {
      await save(next);
      await refresh();
    } catch {
      setOn(!next);
      setError('Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <span id={id} className="text-[15px]">
          {label}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={id}
          disabled={busy}
          onClick={() => void toggle()}
          className={`vekt-press relative h-7 w-12 shrink-0 rounded-full transition-colors after:absolute after:-inset-x-1 after:-inset-y-2 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg disabled:opacity-50 ${on ? 'bg-mark' : 'bg-hair-strong'}`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform ${on ? 'translate-x-5' : ''}`}
          />
        </button>
      </div>
      <p className="text-[15px] leading-[1.4] text-fg-muted">{note}</p>
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {error}
      </p>
    </div>
  );
}

function PrivacyToggle({ showName }: { showName: boolean }) {
  return (
    <PrivacySwitch
      id="privacy-label"
      label="Show my name to everyone"
      note={'When off, people outside your crew see "A climber". Your sends count the same.'}
      value={showName}
      save={postPrivacy}
    />
  );
}

function PrivateAccountToggle({ privateAccount, meId }: { privateAccount: boolean; meId: string }) {
  const qc = useQueryClient();
  // Your own climber page is cached for 30 s: refetch it so it shows the new setting.
  const save = async (on: boolean) => {
    await postPrivateAccount(on);
    await qc.invalidateQueries({ queryKey: climberKey(meId) });
  };
  return (
    <PrivacySwitch
      id="private-account-label"
      label="Private account"
      note="Others see only your name on your profile. Your sessions still show in the feed; to hide one, make that session private."
      value={privateAccount}
      save={save}
    />
  );
}

function BlockedList() {
  const qc = useQueryClient();
  const blocks = useQuery({ queryKey: BLOCKS_KEY, queryFn: fetchBlocks, retry: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function unblock(userId: string) {
    setBusy(userId);
    setError('');
    try {
      await unblockPlayer(userId);
      await Promise.all([BLOCKS_KEY, CREW_KEY, INBOX_KEY, LEAGUE_KEY].map((queryKey) => qc.invalidateQueries({ queryKey })));
    } catch {
      setError('Couldn’t unblock. Try again.');
    } finally {
      setBusy(null);
    }
  }

  const list = blocks.data ?? [];
  return (
    <div className="flex flex-col gap-1 pt-2">
      <h3 id="blocked-label" className="text-[15px] font-semibold">
        Blocked climbers
      </h3>
      {blocks.isPending ? (
        <p className="text-[15px] text-fg-muted" aria-busy="true">Loading</p>
      ) : blocks.isError ? (
        <button type="button" onClick={() => void blocks.refetch()} className={action}>
          Couldn’t load. Try again
        </button>
      ) : list.length === 0 ? (
        <p className="text-[15px] text-fg-muted">Nobody blocked.</p>
      ) : (
        <ul aria-labelledby="blocked-label" data-blocked className="flex flex-col">
          {list.map((b) => (
            <li key={b.userId} className="flex min-h-14 items-center justify-between gap-4 border-t border-hair">
              <span className="truncate text-[15px]">{b.displayName}</span>
              <button
                type="button"
                aria-label={`Unblock ${b.displayName}`}
                disabled={busy === b.userId}
                onClick={() => void unblock(b.userId)}
                className={pill}
              >
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {error}
      </p>
    </div>
  );
}

// The export is a file download, which the app's WebView can't save: in the app it opens the website's Settings.
const WEB_SETTINGS = 'https://vektclimb.com/settings';

export function Download({ label = 'Download my data', blurb = true }: { label?: string; blurb?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (isNative())
    return (
      <div className="flex flex-col gap-1">
        {blurb && <p className="text-[15px] leading-[1.4]">Your data export downloads from the website. Sign in at vektclimb.com and download it from Settings.</p>}
        <button type="button" onClick={() => void openInBrowser(WEB_SETTINGS)} className={action}>
          {label} on vektclimb.com
        </button>
      </div>
    );

  async function download() {
    setBusy(true);
    setError('');
    try {
      await downloadMyData();
    } catch {
      setError('Couldn’t download. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      {blurb && <p className="text-[15px] leading-[1.4]">Download everything VEKT has stored about you as a JSON file.</p>}
      <button type="button" disabled={busy} onClick={() => void download()} className={action}>
        {label}
      </button>
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {error}
      </p>
    </div>
  );
}

export function DownloadCsv() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const label = 'Download my climbs (CSV)';

  if (isNative())
    return (
      <div className="flex flex-col gap-1">
        <button type="button" onClick={() => void openInBrowser(WEB_SETTINGS)} className={action}>
          {label} on vektclimb.com
        </button>
      </div>
    );

  async function download() {
    setBusy(true);
    setMessage('');
    try {
      const { capped } = await downloadMyClimbsCsv();
      setMessage(cappedNote(capped));
    } catch (err) {
      setMessage(downloadErrorLine(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <p className="text-[15px] leading-[1.4]">A spreadsheet of every climb you’ve logged: date, gym, wall, grade, result and your notes.</p>
      <button type="button" disabled={busy} onClick={() => void download()} className={action}>
        {label}
      </button>
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {message}
      </p>
    </div>
  );
}

/** K24: pick a CSV made from the template, see what it would do, then add it. Online only. */
export function ImportCsv() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: IMPORTS_KEY, queryFn: fetchImports, retry: false });
  const input = useRef<HTMLInputElement>(null);
  const file = useRef<File | null>(null);
  const [phase, setPhase] = useState<ImportPhase>({ kind: 'idle' });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');

  const refreshYou = () => Promise.all([IMPORTS_KEY, PROGRESS_KEY, SESSIONS_KEY].map((queryKey) => qc.invalidateQueries({ queryKey })));

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = ''; // so choosing the same file again fires a change
    if (!picked) return;
    file.current = picked;
    setPhase({ kind: 'checking' });
    try {
      setPhase({ kind: 'preview', preview: await previewImport(picked) });
    } catch (err) {
      setPhase({ kind: 'error', line: importErrorLine(err) });
    }
  }

  async function add() {
    if (phase.kind !== 'preview' || !file.current) return;
    setPhase({ kind: 'adding', preview: phase.preview });
    try {
      const { added } = await commitImport(file.current);
      setPhase({ kind: 'done', added });
      file.current = null;
      void refreshYou();
    } catch (err) {
      setPhase({ kind: 'error', line: importErrorLine(err) });
    }
  }

  async function remove(id: string) {
    setRemoving(true);
    setRemoveError('');
    try {
      await removeImport(id);
      setConfirmId(null);
      await refreshYou();
    } catch {
      setRemoveError('Couldn’t remove. Try again.');
    } finally {
      setRemoving(false);
    }
  }

  return (
    <ImportCsvView
      phase={phase}
      imports={list.data ?? []}
      confirmId={confirmId}
      removing={removing}
      removeError={removeError}
      inputRef={input}
      onFile={(e) => void onFile(e)}
      onPick={() => input.current?.click()}
      onAdd={() => void add()}
      onCancel={() => {
        file.current = null;
        setPhase({ kind: 'idle' });
      }}
      onAskRemove={(id) => {
        setRemoveError('');
        setConfirmId(id);
      }}
      onRemove={(id) => void remove(id)}
      onKeep={() => setConfirmId(null)}
    />
  );
}

const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: 'system', label: 'System' },
  { mode: 'light', label: 'Light' },
  { mode: 'dark', label: 'Dark' },
];

const PETAL_SIDES: { side: PetalSide; label: string }[] = [
  { side: 'right', label: 'Opens right' },
  { side: 'left', label: 'Opens left' },
];

function PetalSideSetting() {
  const [side, setSide] = usePetalSide();

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = PETAL_SIDES.findIndex((p) => p.side === side);
    const next = PETAL_SIDES[(at + step + PETAL_SIDES.length) % PETAL_SIDES.length]!;
    setSide(next.side);
    e.currentTarget.querySelector<HTMLElement>(`[data-petal-side="${next.side}"]`)?.focus();
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Log menu side" onKeyDown={onKeyDown} className="flex gap-2">
        {PETAL_SIDES.map(({ side: s, label }) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={side === s}
            tabIndex={side === s ? 0 : -1}
            data-petal-side={s}
            data-active={side === s || undefined}
            onClick={() => setSide(s)}
            className="vekt-chip flex-1 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-[15px] leading-[1.4] text-fg-muted">Hold a climb on the map to log it. The menu opens on this side.</p>
    </div>
  );
}

function Appearance() {
  const [mode, setMode] = useThemeMode();

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = MODES.findIndex((m) => m.mode === mode);
    const next = MODES[(at + step + MODES.length) % MODES.length]!;
    setMode(next.mode);
    e.currentTarget.querySelector<HTMLElement>(`[data-mode="${next.mode}"]`)?.focus();
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Appearance" onKeyDown={onKeyDown} className="flex gap-2">
        {MODES.map(({ mode: m, label }) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            tabIndex={mode === m ? 0 : -1}
            data-mode={m}
            data-active={mode === m || undefined}
            onClick={() => setMode(m)}
            className="vekt-chip flex-1 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-[15px] leading-[1.4] text-fg-muted">System follows your phone.</p>
      <AccentPicker />
    </div>
  );
}

/** Beta only (owner, 2026-12-13): try VEKT in Momentum's orange. Remove with design/accent.ts. */
function AccentPicker() {
  const [accent, setAccent] = useAccent();

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = ACCENTS.findIndex((a) => a.accent === accent);
    const next = ACCENTS[(at + step + ACCENTS.length) % ACCENTS.length]!;
    setAccent(next.accent);
    e.currentTarget.querySelector<HTMLElement>(`[data-accent-option="${next.accent}"]`)?.focus();
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      <h3 id="accent-label" className="text-[15px] font-medium">Accent colour (beta)</h3>
      <div role="radiogroup" aria-labelledby="accent-label" onKeyDown={onKeyDown} className="flex gap-2">
        {ACCENTS.map(({ accent: a, label }) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={accent === a}
            tabIndex={accent === a ? 0 : -1}
            data-accent-option={a}
            data-active={accent === a || undefined}
            onClick={() => setAccent(a)}
            className="vekt-chip flex-1 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            {label}
          </button>
        ))}
      </div>
      <BrandMark className="h-14 self-start" />
      <p className="text-[15px] leading-[1.4] text-fg-muted">Momentum is the amber from Momentum’s logo. Soft is a paler orange. Saved on this device.</p>
    </div>
  );
}

/** One settings section: a sentence-case 15/600 header, split from the next by the 8 px tile band. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b-8 border-tile px-4 py-4 last:border-b-0 lg:px-8">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsScreen() {
  const me = useMe();
  let body: ReactNode;
  if (me.isPending) body = <p className="p-4 text-[14px] text-fg-muted" aria-busy="true">Loading settings</p>;
  else if (me.isError)
    body = (
      <div role="alert" className="flex flex-col items-start gap-2 px-4 py-6 lg:px-8 lg:py-10">
        <p className="text-[15px] leading-[1.3] font-semibold">Could not load settings.</p>
        <button type="button" onClick={() => void me.refetch()} className={action}>
          Try again
        </button>
      </div>
    );
  else if (!me.data || me.data.birthYear == null)
    body = (
      <div className="flex flex-col gap-4 px-4 py-6 lg:px-8 lg:py-10">
        <Lede>Sign in to change your name or download your data.</Lede>
        <Link to="/onboarding" className={action}>
          Sign in
        </Link>
      </div>
    );
  else
    body = (
      <div className="flex flex-col lg:max-w-[720px] lg:py-6">
        <Section title="Appearance">
          <Appearance />
          <PetalSideSetting />
        </Section>
        <Section title="Your name">
          <NameForm initialName={me.data.displayName} birthYear={me.data.birthYear} />
        </Section>
        <Section title="Height and reach">
          <BodySizeForm initial={me.data.body} />
        </Section>
        <Section title="Crew">
          <CrewSettings />
        </Section>
        <Section title="Following">
          <FollowingSettings />
        </Section>
        <Section title="Privacy">
          <PrivacyToggle showName={me.data.showName} />
          <PrivateAccountToggle privateAccount={me.data.privateAccount} meId={me.data.id} />
          <BlockedList />
        </Section>
        <Section title="Notifications">
          <NotificationSettings prefs={me.data.push} />
        </Section>
        {isNative() && (
          <Section title="Apple Health">
            <HealthSettings />
          </Section>
        )}
        <Section title="Your data">
          <Download />
          <DownloadCsv />
          <ImportCsv />
          <div className="flex flex-col">
            <Link to="/settings/delete" className={rowLink}>
              Delete account
            </Link>
            <Link to="/privacy" className={rowLink}>
              Privacy Policy
            </Link>
            <Link to="/terms" className={rowLink}>
              Terms of Use
            </Link>
            <a href={`mailto:${CONTACT}`} className={rowLink}>
              Contact us
            </a>
          </div>
        </Section>
      </div>
    );

  return (
    <Frame title="Settings" back={<BackButton />}>
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
