// Settings sheet, Account: the pages pushed from its rows. Same saves as the Settings page (screens/Settings.tsx), in
// the sheet's look: name, height and reach, and deleting the account.
import type { BodySize } from '@vekt/shared';
import { useState, type FormEvent } from 'react';
import { ask } from '../design/confirm';
import { haptics } from '../design/haptics';
import { SheetRows } from '../design/sheetKit';
import { openInBrowser } from '../native/feel';
import { mapFirstOn } from '../map/mapFirst';
import { isNative } from '../native/platform';
import { releaseNativePush } from '../native/push';
import { PARKED } from '../parked';
import { deleteAccount, downloadMyData } from '../safety/api';
import { NAME_RULE } from '../screens/Settings';
import { ApiError, saveProfile, useMe, useRefreshMe } from '../session';
import { saveBody } from './BodySize';
import { BottomAction } from '../design/foot';
import { FillButton, GroupLabel, GroupNote, fieldInput, fieldLabel } from './rows';

export function NamePage({ initialName, birthYear }: { initialName: string; birthYear: number }) {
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
      haptics.selectionChanged();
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
    <form id="name-form" onSubmit={submit} aria-label="Display name" className="mx-4 mt-5 flex flex-col gap-2">
      <label className="flex flex-col gap-1.5">
        <span className={fieldLabel}>Display name</span>
        <input
          className={fieldInput}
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
      <p className="px-1 text-[13px] leading-[1.35] text-[#8E8D95]">{NAME_RULE}</p>
      <p role="alert" data-name-status className="min-h-5 px-1 text-[15px] font-medium">
        {error || (saved ? 'Saved' : '')}
      </p>
      <BottomAction>
        <FillButton type="submit" form="name-form" disabled={busy} name="save-name" className="w-full">
          Save
        </FillButton>
      </BottomAction>
    </form>
  );
}

const show = (v: number | null) => (v === null ? '' : String(v));

/** "178, 183 cm" (height, then reach), short enough to sit beside the row's title; or what is missing. */
export function bodySummary(b: BodySize): string {
  if (b.heightCm === null && b.reachCm === null) return 'Not set';
  if (b.reachCm === null) return `${b.heightCm} cm`;
  if (b.heightCm === null) return `Reach ${b.reachCm} cm`;
  return `${b.heightCm}, ${b.reachCm} cm`;
}

export function BodyPage({ initial }: { initial: BodySize }) {
  const refresh = useRefreshMe();
  const [height, setHeight] = useState(show(initial.heightCm));
  const [reach, setReach] = useState(show(initial.reachCm));
  const [error, setError] = useState<{ field: 'height' | 'reach' | null; message: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const result = await saveBody(height, reach);
    if (result.ok) {
      await refresh();
      haptics.selectionChanged();
      setSaved(true);
    } else setError(result);
    setBusy(false);
  }

  const field = (label: string, value: string, set: (v: string) => void, which: 'height' | 'reach') => (
    <label className="flex flex-col gap-1.5">
      <span className={fieldLabel}>{label}</span>
      <span className="relative block">
        <input
          className={`${fieldInput} pr-14`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          value={value}
          onChange={(e) => {
            set(e.target.value);
            setSaved(false);
          }}
          aria-invalid={error?.field === which}
        />
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[15px] text-fg-muted">
          cm
        </span>
      </span>
    </label>
  );

  return (
    <form id="body-form" onSubmit={submit} aria-label="Height and reach" className="mx-4 mt-5 flex flex-col gap-3">
      {field('Height', height, setHeight, 'height')}
      {field('Reach (arm span)', reach, setReach, 'reach')}
      <p className="px-1 text-[13px] leading-[1.35] text-[#8E8D95]">Fingertip to fingertip, arms out wide. Optional, and only you can see these. 5 ft 10 in is 178 cm.</p>
      <p role="alert" data-body-status className="min-h-5 px-1 text-[15px] font-medium">
        {error?.message ?? (saved ? 'Saved' : '')}
      </p>
      <BottomAction>
        <FillButton type="submit" form="body-form" disabled={busy} name="save-body" className="w-full">
          Save
        </FillButton>
      </BottomAction>
    </form>
  );
}

// The export is a file download, which the app's WebView can't save: in the app it opens the website's Settings.
export const WEB_SETTINGS = 'https://vektclimb.com/settings';

/** What deleting the account takes with it. */
export const GOES = ['Your name', 'Your sends', 'Your crew membership', 'Your reactions', 'Your recap cards'];

/** The list a climber sees. Map-first: crews are parked (parked.ts), so the crew line shows only to someone in a crew. */
export const goesFor = (mapFirst: boolean, inCrew: boolean): string[] =>
  mapFirst && PARKED.crews && !inCrew ? GOES.filter((g) => g !== 'Your crew membership') : GOES;

/** The one confirm (D16) before the account goes: true once Delete is tapped. */
export const confirmDelete = (): Promise<boolean> =>
  ask('Delete your account? You can restore it within 30 days.', { yes: 'Delete', no: 'Cancel', destructive: true, name: 'delete-account' });

/** Delete account (the sheet's page and /settings/delete): what goes, the 30 days, an export first, then the red button and its question. */
export function DeletePage({ onDeleted }: { onDeleted: () => Promise<void> | void }) {
  const me = useMe();
  const mapFirst = mapFirstOn();
  const refresh = useRefreshMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [exportLine, setExportLine] = useState('');
  const [exporting, setExporting] = useState(false);

  async function exportFirst() {
    if (isNative()) return void openInBrowser(WEB_SETTINGS);
    // One download at a time, as the Settings page's Download does.
    setExporting(true);
    setExportLine('');
    try {
      await downloadMyData();
    } catch {
      setExportLine('Couldn’t download. Try again.');
    } finally {
      setExporting(false);
    }
  }

  async function remove() {
    if (!(await confirmDelete())) return;
    setBusy(true);
    setError('');
    try {
      // In the app, this phone stops getting pushes first (while still signed in), so the next player on it starts with push off.
      if (isNative()) await releaseNativePush().catch(() => {});
      await deleteAccount();
      haptics.selectionChanged();
      await refresh(); // the session is gone, so /api/me now answers signed out
      await onDeleted();
    } catch {
      setError('Couldn’t delete. Try again.');
      setBusy(false);
    }
  }

  return (
    <div data-delete-account>
      <GroupLabel>What goes</GroupLabel>
      {/* The sheet kit's grouped rows, as a list (no box of its own): each is a fact, nothing to tap. Map-first: a fact
          row's height (rows.tsx FactRow); the switch-off page keeps the height it had. */}
      <SheetRows>
        <ul className="contents">
          {goesFor(mapFirst, me.data?.crewId != null).map((g) => (
            <li key={g} className={`flex ${mapFirst ? 'h-[50px]' : 'h-[46px]'} items-center border-t border-white/[0.08] px-4 text-[16px] first:border-t-0`}>
              {g}
            </li>
          ))}
        </ul>
      </SheetRows>
      <GroupNote>You have 30 days to change your mind by signing back in.</GroupNote>
      <div className="mx-4 mt-6 flex flex-col gap-3">
        <FillButton plain disabled={exporting} onTap={() => void exportFirst()} name="export-first" className="w-full">
          {isNative() ? 'Export first on vektclimb.com' : 'Export first'}
        </FillButton>
        {exportLine && (
          <p role="alert" className="px-1 text-[15px] font-medium">
            {exportLine}
          </p>
        )}
        <FillButton danger disabled={busy} onTap={() => void remove()} name="delete-account" className="w-full">
          Delete my account
        </FillButton>
        <p role="alert" className="min-h-5 px-1 text-[15px] font-medium">
          {error}
        </p>
      </div>
    </div>
  );
}
