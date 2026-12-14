import { Link } from '@tanstack/react-router';
import { defaultInk, type GradeBadge, type InkId, type Profile } from '@vekt/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { useGameOn } from '../gym/useGameOn';
import { Icon } from '../design/icons';
import { RemixIcon } from '../design/remixIcons';
import { PhotoHeader } from '../design/Photo';
import { InboxBell } from '../inbox/InboxBell';
import { DivisionRow } from '../profile/DivisionRow';
import { InkPicker } from '../profile/InkPicker';
import { NameIt } from '../profile/NameIt';
import { levelSentence, titlesLine } from '../profile/copy';
import { ClimberDna, DnaView } from '../profile/dna/ClimberDna';
import { MADE_UP_DNA } from '../profile/dna/fixtures';
import { ProgressSection } from '../profile/progress/ProgressSection';
import { useProfile } from '../profile/useProfile';
import { ListsEntry } from '../lists/ListsEntry';
import { ProjectsEntry } from '../projects/ProjectsEntry';
import { SetterToolsEntry } from '../profile/SetterToolsEntry';
import { SessionsSection } from '../sessions/SessionsSection';
import { WeekModule } from '../sessions/WeekModule';
import { signOut, useMe, useRefreshMe } from '../session';

const TEXT_ACTION = 'vekt-press inline-flex min-h-11 items-center self-start px-2 text-[15px] font-medium underline underline-offset-4';
const note = 'text-[15px] leading-[1.4] text-fg-muted';
// One formatter for every date on the tab: toLocaleDateString builds a new one per call, which cost
// about 60 ms on a phone when You opened.
const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const date = (ms: number) => DATE.format(ms);

/** The Strava pass's section: the 8 px tile band above it, then a sentence-case header. */
const SECTION = 'border-t-8 border-tile px-4 pt-4 pb-4';

function Section({ title, children, className = '', id }: { title: string; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`${SECTION} ${className}`}>
      <h2 className="pb-2 text-[15px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** One kind of trophy inside the Trophies section. */
function Trophies({ title, data, children }: { title: string; data?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <h3 className="pb-1 text-[13px] text-fg-muted">{title}</h3>
      <ul data-history={data === 'history' || undefined}>{children}</ul>
    </div>
  );
}

function Banner({ champion }: { champion: boolean }) {
  return (
    <svg viewBox="0 0 16 22" className="h-[22px] w-4 shrink-0" aria-hidden="true">
      <path d="M1 1h14v20l-7-5-7 5z" fill={champion ? 'var(--vermilion)' : 'none'} stroke="var(--fg)" />
    </svg>
  );
}

const ROW = 'vekt-press flex min-h-14 w-full items-center gap-3 px-4 text-left text-[15px] text-fg';

/** Your own pages, one tap from the top of You (owner, 2026-12-10). Sessions jumps to the list further down this page. */
function Shortcuts() {
  return (
    <nav aria-label="Your pages" data-you-shortcuts className="px-4">
      <button
        type="button"
        data-sessions-entry
        onClick={() => document.getElementById('you-sessions')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        className="vekt-press flex min-h-14 w-full items-center gap-3 border-t border-hair text-left text-fg"
      >
        <span className="flex-1 text-[15px]">Sessions</span>
        <Icon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
      </button>
      <ProjectsEntry />
      <ListsEntry />
      <SetterToolsEntry />
    </nav>
  );
}

/** The header's way in to Settings, beside the inbox bell. */
function SettingsGear() {
  return (
    <Link to="/settings" aria-label="Settings" data-settings-gear className="vekt-press grid size-11 place-items-center text-fg">
      <RemixIcon name="settings" className="size-6" />
    </Link>
  );
}

function Account() {
  const refresh = useRefreshMe();
  const [busy, setBusy] = useState(false);
  return (
    <div className="border-t-8 border-tile">
      <Link to="/settings" className={ROW}>
        <span className="flex-1">Settings</span>
        <Icon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
      </Link>
      <button
        type="button"
        disabled={busy}
        className={`${ROW} border-t border-hair disabled:opacity-50`}
        onClick={async () => {
          setBusy(true);
          try {
            await signOut();
          } finally {
            await refresh();
            setBusy(false);
          }
        }}
      >
        Sign out
      </button>
    </div>
  );
}

function SignedOut() {
  return (
    <div className="min-w-0 lg:grid lg:grid-cols-12">
      <div className="px-4 py-4 lg:col-span-4 lg:px-8 lg:py-8">
        <p className="max-w-[40ch] text-[15px] leading-[1.4]">Your Climber DNA grows from the climbs you log. Banked sets, set banners and FA names collect here.</p>
        <Link to="/onboarding" className="vekt-cta mt-3.5 w-full">
          Sign in
        </Link>
      </div>
      <section className={`${SECTION} min-w-0 lg:col-span-8 lg:border-t-0 lg:pt-8`}>
        <h2 className="text-[15px] font-semibold">Climber DNA</h2>
        <p data-dna-example className="pb-2.5 text-[13px] text-fg-muted">
          An example climber.
        </p>
        <DnaView dna={MADE_UP_DNA} />
      </section>
    </div>
  );
}

function Retry({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" data-retry className="flex flex-col items-start gap-2 px-4 py-6 lg:px-8 lg:py-10">
      <p className="text-[17px] leading-[1.4]">Couldn't load {what}.</p>
      <button type="button" onClick={onRetry} className={`${TEXT_ACTION} -ml-2`}>
        Try again
      </button>
    </div>
  );
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join('')
    .toUpperCase();
}

function Stat({ label, value, ...rest }: { label: string; value: string } & Record<`data-${string}`, boolean>) {
  return (
    <div>
      <span className="block text-[13px] text-fg-muted">{label}</span>
      <span className="text-[22px] font-semibold tabular-nums" {...rest}>
        {value}
      </span>
    </div>
  );
}

/** Who you are: avatar, name, level and titles, then grade / hardest / XP as plain stats. */
function Identity({ name, tier, provisional, profile, grade }: { name: string; tier: string; provisional: boolean; profile: Profile; grade: GradeBadge }) {
  const gameOn = useGameOn();
  const lvl = levelSentence(tier, provisional, profile.level, profile.xpToNext);
  return (
    <div data-identity>
      <div className="flex items-center gap-3 px-4 pt-4 pb-1">
        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-indigo text-[20px] font-semibold text-on-accent">
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[22px] leading-tight font-semibold">{name}</p>
          {gameOn && (
            <p data-level className="mt-0.5 text-[13px] text-fg-muted tabular-nums">
              {lvl.lead}
              {lvl.next && (
                <>
                  <span data-xp>{lvl.next}</span>
                  {lvl.rest}
                </>
              )}
            </p>
          )}
          <p data-titles className="text-[13px] text-fg-muted">
            {titlesLine(profile.titles)}
          </p>
        </div>
      </div>
      {/* Kaya's Climbing Level: the grade you send consistently, then your hardest. */}
      <div className={`grid ${gameOn ? 'grid-cols-3' : 'grid-cols-2'} px-4 pt-3.5 pb-4`}>
        <Stat label="Grade" value={grade.consistent == null ? 'New' : `V${grade.consistent}`} data-grade-badge />
        <Stat label="Hardest" value={grade.hardest == null ? '–' : `V${grade.hardest}`} data-grade-hardest />
        {gameOn && <Stat label="Total XP" value={profile.xp.toLocaleString('en-US')} />}
      </div>
    </div>
  );
}

function Signed({ name, tier, provisional, profile, grade, ink, meId }: { name: string; tier: string; provisional: boolean; profile: Profile; grade: GradeBadge; ink: InkId; meId: string }) {
  const { banners, faNames, faRights, history, division } = profile;
  const gameOn = useGameOn();
  // The tab mounts over three frames: the name and level, then the helix block, then everything under it
  // (off screen on a phone). Building and laying out the whole page on the tap was one long task.
  const [step, setStep] = useState(0);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      setStep(1);
      second = requestAnimationFrame(() => setStep(2));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);
  return (
    <div className="min-w-0 pb-6 lg:grid lg:grid-cols-12 lg:items-start">
      <div className="min-w-0 lg:col-span-4 lg:border-r lg:border-hair">
        <PhotoHeader photo="gym-reach" className="h-[180px]" />
        <Identity name={name} tier={tier} provisional={provisional} profile={profile} grade={grade} />
        <Shortcuts />
        {gameOn && division && (
          <div className="border-t-8 border-tile">
            <DivisionRow div={division} meId={meId} />
          </div>
        )}
        <WeekModule enabled />
      </div>

      <Section title="Climber DNA" className="min-w-0 lg:col-span-8 lg:border-t-0">
        {step >= 1 && <ClimberDna />}
      </Section>

      {step >= 2 && (
        <div className="min-w-0 lg:col-span-12">
          <ProgressSection enabled />

          {faRights.length > 0 && (
            <Section title="Name your features">
              <ul className="grid gap-4 lg:grid-cols-2">
                {faRights.map((r) => (
                  <li key={r.climbId} data-fa-right className="flex flex-col gap-2">
                    <p className="text-[15px]">
                      {r.wall}, {r.grade}. The first ascent is yours.
                    </p>
                    <NameIt climbId={r.climbId} label={`${r.wall} ${r.grade}`} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {/* Strava's activity list, then the trophy case; empty trophy kinds stay out of the way. */}
          <div className="lg:grid lg:grid-cols-12">
            <Section id="you-sessions" title="Sessions" className={gameOn ? 'lg:col-span-7' : 'lg:col-span-12'}>
              <SessionsSection enabled />
            </Section>
            {gameOn && (
            <Section title="Trophies" className="lg:col-span-5">
              {faNames.length === 0 && banners.length === 0 && history.length === 0 ? (
                <p data-trophies-empty className={note}>
                  No trophies yet. First ascents you name, set banners and banked sets show up here.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {faNames.length > 0 && (
                    <Trophies title="FA names">
                      {faNames.map((f) => (
                        <li key={f.climbId} className="flex min-h-12 items-center justify-between gap-3 border-t border-hair">
                          <span className="text-[15px] font-semibold">{f.name}</span>
                          <span className={note}>{f.wall}</span>
                        </li>
                      ))}
                    </Trophies>
                  )}
                  {banners.length > 0 && (
                    <Trophies title="Set banners">
                      {banners.map((b) => (
                        <li key={`${b.setId}:${b.tier}`} className="flex min-h-12 items-center gap-3 border-t border-hair">
                          <Banner champion={b.champion} />
                          <span className="text-[15px]">{b.wall}</span>
                          <span className={`${note} ml-auto`}>
                            {b.champion ? 'Champion, ' : ''}
                            {date(b.at)}
                          </span>
                        </li>
                      ))}
                    </Trophies>
                  )}
                  {history.length > 0 && (
                    <Trophies title="Banked sets" data="history">
                      {history.map((h) => (
                        <li key={`${h.setId}:${h.tier}`} className="flex min-h-12 items-center gap-3 border-t border-hair">
                          <span className="text-[15px]">{h.wall}</span>
                          <span className="ml-auto text-[15px] tabular-nums">{h.xp} XP</span>
                          {h.recap ? (
                            <a
                              href={`/api/recap/${encodeURIComponent(h.setId)}`}
                              target="_blank"
                              rel="noreferrer"
                              data-recap-link
                              aria-label={`Recap card, ${h.wall}`}
                              className="vekt-press inline-flex min-h-11 items-center px-2 -mr-2 text-[15px] font-medium text-yours"
                            >
                              Recap
                            </a>
                          ) : (
                            <span className={`${note} whitespace-nowrap`}>{date(h.at)}</span>
                          )}
                        </li>
                      ))}
                    </Trophies>
                  )}
                </div>
              )}
            </Section>
            )}
          </div>

          {gameOn && (
            <Section title="Your ink">
              <InkPicker current={ink} />
            </Section>
          )}

          <Account />
        </div>
      )}
    </div>
  );
}

export function ProfileScreen() {
  const me = useMe();
  const user = me.data ?? undefined;
  const complete = user?.profileComplete === true;
  const profile = useProfile(complete);

  let body: ReactNode;
  if (me.isPending) body = <p className={`${note} p-4`} aria-busy="true">Reading your profile.</p>;
  else if (me.isError) body = <Retry what="your profile" onRetry={() => void me.refetch()} />; // a server error is not a sign-out
  else if (!user) body = <SignedOut />;
  else if (!complete) {
    body = (
      <div className="flex flex-col gap-2 px-4 py-6 lg:px-8">
        <p className="text-[17px] leading-[1.4]">Finish your profile to see your level and ribbon.</p>
        <Link to="/onboarding" className={`${TEXT_ACTION} -ml-2`}>
          Finish profile
        </Link>
        {/* Staff who never finish a climber profile still need the way in. */}
        <SetterToolsEntry />
      </div>
    );
  } else if (profile.isError) body = <Retry what="your profile" onRetry={() => void profile.refetch()} />;
  else if (!profile.data) body = <p className={`${note} p-4`} aria-busy="true">Reading your profile.</p>;
  else body = <Signed name={user.displayName} tier={user.tier.tier} provisional={user.tier.provisional} profile={profile.data} grade={user.grade} ink={user.ink ?? defaultInk(user.id)} meId={user.id} />;

  return (
    <Frame
      title="You"
      action={
        <span className="flex items-center">
          <InboxBell />
          <SettingsGear />
        </span>
      }
    >
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
