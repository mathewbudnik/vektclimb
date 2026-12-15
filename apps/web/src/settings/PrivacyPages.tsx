// Settings sheet, Privacy and safety: who you blocked, who you follow, your data. The same calls as the Settings page
// (screens/Settings.tsx, settings/FollowingSettings.tsx), as rows with a small glass button at the end.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { CREW_KEY } from '../crew/useCrew';
import { GlassButton } from '../design/GlassButton';
import { SheetRow, SheetRows } from '../design/sheetKit';
import { unfollow } from '../feed/api';
import { useFollowing } from '../feed/useFeed';
import { HealthSettings } from '../health/HealthSettings';
import { INBOX_KEY } from '../inbox/useInbox';
import { openInBrowser } from '../native/feel';
import { isNative } from '../native/platform';
import { BLOCKS_KEY, downloadMyClimbsCsv, downloadMyData, fetchBlocks, unblockPlayer } from '../safety/api';
import { cappedNote, downloadErrorLine } from '../safety/exportFile';
import { ImportCsv } from '../screens/Settings';
import { LEAGUE_KEY } from '../stack/useLeague';
import { WEB_SETTINGS } from './AccountPages';
import { FillButton, GroupLabel, GroupNote, PageText } from './rows';

export const useBlocks = () => useQuery({ queryKey: BLOCKS_KEY, queryFn: fetchBlocks, retry: false });

/** One person with a small glass action at the end (Unblock, Unfollow). */
function PersonRow({ name, action, label, busy, onTap }: { name: string; action: string; label: string; busy: boolean; onTap: () => void }) {
  return (
    <div className="flex min-h-[54px] items-center gap-3 px-4 py-1.5">
      <span className="min-w-0 flex-1 truncate text-[16px]">{name}</span>
      <GlassButton shape="capsule" radius={17} aria-label={label} disabled={busy} onClick={onTap} className="h-[34px] px-4 text-[14px] font-semibold disabled:opacity-50">
        {action}
      </GlassButton>
    </div>
  );
}

function Retry({ onTap, children }: { onTap: () => void; children: ReactNode }) {
  return (
    <div className="mx-4 mt-5">
      <FillButton plain onTap={onTap} name="retry" className="w-full">
        {children}
      </FillButton>
    </div>
  );
}

export function BlockedPage() {
  const qc = useQueryClient();
  const blocks = useBlocks();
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
  if (blocks.isPending) return <PageText muted>Loading</PageText>;
  if (blocks.isError) return <Retry onTap={() => void blocks.refetch()}>Couldn’t load. Try again</Retry>;
  return (
    <div>
      {list.length === 0 ? (
        <PageText muted>Nobody blocked.</PageText>
      ) : (
        <div data-blocked>
          <SheetRows>
            {list.map((b) => (
              <PersonRow key={b.userId} name={b.displayName} action="Unblock" label={`Unblock ${b.displayName}`} busy={busy === b.userId} onTap={() => void unblock(b.userId)} />
            ))}
          </SheetRows>
        </div>
      )}
      <GroupNote>People you block don’t see you on the social side of VEKT, and you don’t see them. They aren’t told.</GroupNote>
      <GroupNote alert>{error}</GroupNote>
    </div>
  );
}

export function FollowingPage() {
  const qc = useQueryClient();
  const following = useFollowing();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function drop(userId: string) {
    setBusy(userId);
    setError('');
    try {
      await unfollow(userId);
      await qc.invalidateQueries({ queryKey: ['feed'] }); // the list and every feed view
    } catch {
      setError('Couldn’t unfollow. Try again.');
    } finally {
      setBusy(null);
    }
  }

  if (following.isPending) return <PageText muted>Loading</PageText>;
  if (following.isError) return <Retry onTap={() => void following.refetch()}>Couldn’t load. Try again</Retry>;
  return (
    <div data-settings-following>
      {following.data.people.length === 0 ? (
        <PageText muted>You don’t follow anyone yet.</PageText>
      ) : (
        <SheetRows>
          {following.data.people.map((p) => (
            <PersonRow key={p.userId} name={p.name} action="Unfollow" label={`Unfollow ${p.name}`} busy={busy === p.userId} onTap={() => void drop(p.userId)} />
          ))}
        </SheetRows>
      )}
      <GroupNote alert>{error}</GroupNote>
    </div>
  );
}

/** Your data: the JSON export and the CSV of your climbs (downloads; in the app, on the website), then the CSV import. */
export function DataPage() {
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const native = isNative();

  async function run(task: () => Promise<{ capped: number | null }>, failed: (err: unknown) => string) {
    setBusy(true);
    setLine('');
    try {
      setLine(cappedNote((await task()).capped));
    } catch (err) {
      setLine(failed(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <SheetRows>
        <SheetRow
          title={native ? 'Download my data on vektclimb.com' : 'Download my data'}
          sub="Everything VEKT stores about you, as a JSON file"
          onTap={() => (native ? void openInBrowser(WEB_SETTINGS) : busy ? undefined : void run(downloadMyData, () => 'Couldn’t download. Try again.'))}
        />
        <SheetRow
          title={native ? 'Download my climbs (CSV) on vektclimb.com' : 'Download my climbs (CSV)'}
          sub="Date, gym, wall, grade, result and your notes"
          onTap={() => (native ? void openInBrowser(WEB_SETTINGS) : busy ? undefined : void run(downloadMyClimbsCsv, downloadErrorLine))}
        />
      </SheetRows>
      <GroupNote alert>{line}</GroupNote>
      <GroupLabel>Import past climbs</GroupLabel>
      <div className="mx-4 mt-5 rounded-[14px] bg-white/[0.06] px-4 py-3">
        <ImportCsv />
      </div>
    </div>
  );
}

/** Apple Health, in the app only (health/HealthSettings.tsx renders nothing on the web). */
export function HealthPage() {
  return (
    <div className="mx-4 mt-5 rounded-[14px] bg-white/[0.06] px-4 py-3">
      <HealthSettings />
    </div>
  );
}
