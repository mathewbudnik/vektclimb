// The settings sheet, opened over the map (map-first). Every setting as grouped glass rows in Apple Settings' order:
// Account, Map, Notifications, Privacy and safety, About and legal. A row with more behind it pushes a page inside the
// same sheet (Back returns), so nothing drops the climber into the old pages. Chrome and rows are the sheet kit's
// (design/sheetKit.tsx, promoted from lab/halftone-map/R7.tsx); the saves are the Settings page's own calls.
// Territory is the gym's own switch (gym.game on the server): there is no per-climber setting yet, so it is a fact row.
import { defaultInk } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useRouterState } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useAccent, ACCENTS } from '../../design/accent';
import { GlassSheet, SheetRow, SheetRows, type Detent } from '../../design/sheetKit';
import { useGym } from '../../gym/GymContext';
import { useGameOn } from '../../gym/useGameOn';
import { CONTACT, PRIVACY, TERMS } from '../../legal/copy';
import { LegalBody } from '../../legal/Legal';
import { usePetalSide } from '../../map/hold/petalSide';
import { isNative } from '../../native/platform';
import { usePush } from '../../push/usePush';
import { postPrivacy, postPrivateAccount } from '../../safety/api';
import { climberKey } from '../../climber/api';
import { onboardingHref } from '../../screens/Onboarding';
import { ME_KEY, signOut, useMe, useRefreshMe } from '../../session';
import { BodyPage, bodySummary, DeletePage, NamePage } from '../../settings/AccountPages';
import { ACCOUNT_EMAIL_KEY, useAccountEmail, useSavedSwitch } from '../../settings/hooks';
import { AccentPage, InkPage, inkHex, inkName, PETAL_SIDES, PetalPage, Swatch } from '../../settings/MapPages';
import { NotificationsPage, pushSummary } from '../../settings/NotificationsPage';
import { BlockedPage, DataPage, FollowingPage, HealthPage } from '../../settings/PrivacyPages';
import { FactRow, FillButton, GroupLabel, GroupNote, LinkRow, PageText, SwitchRow } from '../../settings/rows';
import { StackHeader, StackPage, usePageStack, useSheetEscape } from '../../settings/sheetStack';
import { useSetterMe } from '../../setter/api';

export type SettingsPageId =
  | 'root'
  | 'name'
  | 'body'
  | 'delete'
  | 'ink'
  | 'petal'
  | 'accent'
  | 'notifications'
  | 'blocked'
  | 'following'
  | 'data'
  | 'health'
  | 'privacy'
  | 'terms';

export const SETTINGS_TITLE: Record<SettingsPageId, string> = {
  root: 'Settings',
  name: 'Name',
  body: 'Height and reach',
  delete: 'Delete account',
  ink: 'Your ink',
  petal: 'Log menu side',
  accent: 'Accent color',
  notifications: 'Notifications',
  blocked: 'Blocked climbers',
  following: 'Following',
  data: 'Your data',
  health: 'Apple Health',
  privacy: 'Privacy Policy',
  terms: 'Terms of Use',
};

/** Pages that need a finished profile: signed out, they fall back to the sign-in line. */
const NEEDS_PROFILE: ReadonlySet<SettingsPageId> = new Set(['name', 'body', 'delete', 'ink', 'notifications', 'blocked', 'following', 'data']);

/** The page an address opens on top of Settings: /settings/delete opens Delete account (Back goes to Settings). */
export function settingsStart(pathname: string): SettingsPageId | undefined {
  return pathname.split('/').filter(Boolean).join('/') === 'settings/delete' ? 'delete' : undefined;
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const [detent, setDetent] = useState<Detent>('full');
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const stack = usePageStack<SettingsPageId>('root', settingsStart(pathname));
  const router = useRouter();
  const me = useMe();
  useSheetEscape(stack.depth, stack.pop);

  /** Another place in the app (sign-in, the setter tool). The host closes the sheet for a page; Back returns here. */
  const go = (href: string) => void router.navigate({ href });

  const profile = me.data && me.data.birthYear != null ? me.data : null;
  let body: ReactNode;
  if (stack.page === 'root') body = <RootPage open={stack.push} go={go} onSignedOut={onClose} />;
  // An address can open one of these pages first (/settings/delete): wait for the account, and signed out offer sign-in,
  // which comes back to the same address.
  else if (NEEDS_PROFILE.has(stack.page) && me.isPending) body = <PageText muted>Loading</PageText>;
  else if (NEEDS_PROFILE.has(stack.page) && !profile)
    body = (
      <>
        <PageText muted>Sign in to change this.</PageText>
        <SheetRows>
          <SheetRow title={me.data ? 'Finish your profile' : 'Sign in'} onTap={() => go(onboardingHref(pathname))} data="sign-in" />
        </SheetRows>
      </>
    );
  else if (stack.page === 'name') body = <NamePage initialName={profile!.displayName} birthYear={profile!.birthYear!} />;
  else if (stack.page === 'body') body = <BodyPage initial={profile!.body} />;
  else if (stack.page === 'delete') body = <DeletePage onDeleted={onClose} />;
  else if (stack.page === 'ink') body = <InkPage current={profile!.ink ?? defaultInk(profile!.id)} />;
  else if (stack.page === 'petal') body = <PetalPage />;
  else if (stack.page === 'accent') body = <AccentPage />;
  else if (stack.page === 'notifications') body = <NotificationsPage prefs={profile!.push} />;
  else if (stack.page === 'blocked') body = <BlockedPage />;
  else if (stack.page === 'following') body = <FollowingPage />;
  else if (stack.page === 'data') body = <DataPage />;
  else if (stack.page === 'health') body = <HealthPage />;
  else body = <LegalBody doc={stack.page === 'privacy' ? PRIVACY : TERMS} inSheet />;

  return (
    <GlassSheet
      name="settings"
      detent={detent}
      setDetent={setDetent}
      onClose={onClose}
      header={<StackHeader title={SETTINGS_TITLE[stack.page]} onBack={stack.depth > 0 ? stack.pop : undefined} onClose={onClose} />}
    >
      <StackPage id={stack.page} dir={stack.dir}>
        {body}
      </StackPage>
    </GlassSheet>
  );
}

type RootProps = { open: (p: SettingsPageId) => void; go: (href: string) => void; onSignedOut: () => void };

function RootPage({ open, go, onSignedOut }: RootProps) {
  const me = useMe();
  if (me.isPending) return <PageText muted>Loading settings</PageText>;
  if (me.isError)
    return (
      <div role="alert" className="mx-4 mt-5 flex flex-col gap-3">
        <p className="px-1 text-[15px] font-semibold">Could not load settings.</p>
        <FillButton plain onTap={() => void me.refetch()} name="retry" className="w-full">
          Try again
        </FillButton>
      </div>
    );
  const data = me.data;
  return (
    <div data-settings-sheet className="pb-4">
      {data && data.birthYear != null ? (
        <AccountGroup open={open} go={go} onSignedOut={onSignedOut} />
      ) : data ? (
        // Signed in without a climber profile (staff often are): finish it, and keep the setter tools and Sign out.
        <div data-settings-account>
          <GroupLabel>Account</GroupLabel>
          <SheetRows>
            <SheetRow title="Finish your profile" sub="A name and your birth year" onTap={() => go(onboardingHref('/settings'))} />
            <SetterRow go={go} />
          </SheetRows>
          <SignOutGroup onSignedOut={onSignedOut} />
        </div>
      ) : (
        <>
          <GroupLabel>Account</GroupLabel>
          <SheetRows>
            <SheetRow title="Sign in" sub="Log climbs and keep your sessions" onTap={() => go(onboardingHref('/settings'))} />
          </SheetRows>
        </>
      )}
      <MapGroup open={open} />
      {data && data.birthYear != null && (
        <>
          <GroupLabel>Notifications</GroupLabel>
          <SheetRows>
            <NotificationsRow open={open} />
          </SheetRows>
          <PrivacyGroup open={open} showName={data.showName} privateAccount={data.privateAccount} meId={data.id} inCrew={data.crewId != null} />
        </>
      )}
      <GroupLabel>About and legal</GroupLabel>
      <SheetRows>
        <SheetRow title="Privacy Policy" onTap={() => open('privacy')} data="privacy" />
        <SheetRow title="Terms of Use" onTap={() => open('terms')} data="terms" />
        <LinkRow title="Contact us" value={CONTACT} href={`mailto:${CONTACT}`} data="contact" />
      </SheetRows>
    </div>
  );
}

function AccountGroup({ open, go, onSignedOut }: RootProps) {
  const me = useMe().data!;
  const email = useAccountEmail(true);
  const gameOn = useGameOn();
  // Your ink sits in Account, as on the Settings page with the switch on (you/MapFirstAccount.tsx, you-sheet.spec.ts).
  const ink = me.profileComplete ? (me.ink ?? defaultInk(me.id)) : null;
  return (
    <div data-settings-account>
      <GroupLabel>Account</GroupLabel>
      <SheetRows>
        <SheetRow title="Name" value={me.displayName} onTap={() => open('name')} data="name" />
        {email && <FactRow title="Email" value={email} data="email" />}
        <SheetRow title="Height and reach" value={bodySummary(me.body)} onTap={() => open('body')} data="body" />
        {gameOn && ink && (
          <SheetRow
            title="Your ink"
            value={
              <span className="inline-flex items-center gap-2">
                <Swatch hex={inkHex(ink)} />
                {inkName(ink)}
              </span>
            }
            onTap={() => open('ink')}
            data="ink"
          />
        )}
        <SetterRow go={go} />
        <SheetRow title="Delete account" onTap={() => open('delete')} data="delete" />
      </SheetRows>
      <SignOutGroup onSignedOut={onSignedOut} />
    </div>
  );
}

/** Setter tools, only for setter staff or owners at the gym the app is showing (as profile/SetterToolsEntry.tsx). */
export function SetterRow({ go }: { go: (href: string) => void }) {
  const { slug, info } = useGym();
  const setter = useSetterMe();
  if (!setter.data?.gyms.some((g) => g.slug === slug)) return null;
  return (
    <div data-setter-entry>
      <SheetRow title="Setter tools" value={info.name} onTap={() => go(`/setter/${slug}`)} />
    </div>
  );
}

function SignOutGroup({ onSignedOut }: { onSignedOut: () => void }) {
  return (
    <SheetRows>
      <SignOutRow onSignedOut={onSignedOut} />
    </SheetRows>
  );
}

/**
 * Posts the sign-out, then refreshes who is signed in; true when that is nobody. A failed post is still checked: the app
 * drops its token after any answered sign-out, a 5xx too, so the player may be signed out all the same.
 */
export async function signOutFlow(post: () => Promise<unknown>, refresh: () => Promise<unknown>, signedOut: () => boolean): Promise<boolean> {
  try {
    await post();
  } catch {
    await refresh();
    return signedOut();
  }
  await refresh();
  return true;
}

/** Sign out: posts it, refreshes who is signed in, forgets the account's email, then `onSignedOut`. A failed post that left the player signed in stays put and says so. */
export function SignOutRow({ onSignedOut }: { onSignedOut: () => void }) {
  const qc = useQueryClient();
  const refresh = useRefreshMe();
  const { slug } = useGym();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <SheetRow
      title={busy ? 'Signing out' : 'Sign out'}
      sub={failed ? 'Couldn’t sign out. Try again.' : undefined}
      chevron={false}
      data="sign-out"
      onTap={async () => {
        if (busy) return;
        setBusy(true);
        setFailed(false);
        const out = await signOutFlow(signOut, refresh, () => qc.getQueryData([...ME_KEY, slug]) === null);
        setBusy(false);
        if (!out) {
          setFailed(true);
          return;
        }
        qc.removeQueries({ queryKey: ACCOUNT_EMAIL_KEY });
        onSignedOut();
      }}
    />
  );
}

function MapGroup({ open }: { open: (p: SettingsPageId) => void }) {
  const gameOn = useGameOn();
  const { info } = useGym();
  const [side] = usePetalSide();
  const [accent] = useAccent();
  return (
    <>
      <GroupLabel>Map</GroupLabel>
      <SheetRows>
        <FactRow title="Territory" value={`${gameOn ? 'On' : 'Off'} at ${info.name}`} data="territory" />
        <SheetRow title="Log menu side" value={PETAL_SIDES.find((p) => p.side === side)?.short} onTap={() => open('petal')} data="petal-side" />
        <SheetRow title="Accent color (beta)" value={ACCENTS.find((a) => a.accent === accent)?.label} onTap={() => open('accent')} data="accent" />
      </SheetRows>
      <GroupNote>Each gym turns territory on or off for everyone who climbs there.</GroupNote>
    </>
  );
}

function NotificationsRow({ open }: { open: (p: SettingsPageId) => void }) {
  const push = usePush();
  return <SheetRow title="Push notifications" value={push.checked ? pushSummary(push.state) : undefined} onTap={() => open('notifications')} data="notifications" />;
}

function PrivacyGroup({
  open,
  showName,
  privateAccount,
  meId,
  inCrew,
}: {
  open: (p: SettingsPageId) => void;
  showName: boolean;
  privateAccount: boolean;
  meId: string;
  inCrew: boolean;
}) {
  const qc = useQueryClient();
  const name = useSavedSwitch(showName, postPrivacy);
  // Your own climber page is cached for 30 s: refetch it so it shows the new setting.
  const priv = useSavedSwitch(privateAccount, async (on) => {
    await postPrivateAccount(on);
    await qc.invalidateQueries({ queryKey: climberKey(meId) });
  });
  return (
    <>
      <GroupLabel>Privacy and safety</GroupLabel>
      <SheetRows>
        <SwitchRow
          label="Show my name to everyone"
          // Crews are parked (parked.ts), so the crew exception is named only to someone already in one (worker names.ts).
          note={
            inCrew
              ? 'When off, people outside your crew see "A climber". Your sends count the same.'
              : 'When off, other climbers see "A climber" instead of your name. Your sends count the same.'
          }
          on={name.on}
          busy={name.busy}
          onToggle={name.toggle}
          data="show-name"
        />
        <SwitchRow
          label="Private account"
          note="Others see only your name on your profile. Your sessions still show in the feed; to hide one, make that session private."
          on={priv.on}
          busy={priv.busy}
          onToggle={priv.toggle}
          data="private-account"
        />
        <SheetRow title="Blocked climbers" onTap={() => open('blocked')} data="blocked" />
        <SheetRow title="Following" onTap={() => open('following')} data="following" />
        <SheetRow title="Your data" sub="Download or import your climbs" onTap={() => open('data')} data="data" />
        {isNative() && <SheetRow title="Apple Health" onTap={() => open('health')} data="health" />}
      </SheetRows>
      <GroupNote alert>{name.error || priv.error}</GroupNote>
    </>
  );
}
