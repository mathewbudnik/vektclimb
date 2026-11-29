import { Link } from '@tanstack/react-router';
import {
  DIVISION_META,
  defaultInk,
  divisionMeta,
  divisionFrameStyle,
  divisionGradientCss,
  type DivisionProfile,
  type GradeBadge,
  type InkId,
  type Profile,
} from '@vekt/shared';
import { useMemo, useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { InboxBell } from '../inbox/InboxBell';
import { InkPicker } from '../profile/InkPicker';
import { NameIt } from '../profile/NameIt';
import { levelSentence, sentenceCase, titlesLine } from '../profile/copy';
import { MasteryHelix } from '../profile/helix/MasteryHelix';
import { OPEN_MASTERY } from '../profile/helix/fixtures';
import { helixFromProfile } from '../profile/helix/fromProfile';
import { useProfile } from '../profile/useProfile';
import { SessionsSection, WeekSummary } from '../sessions/SessionsSection';
import { signOut, useMe, useRefreshMe } from '../session';
import { DivisionCrest } from '../stack/DivisionCrest';

const TEXT_ACTION = 'vekt-press inline-flex min-h-11 items-center self-start px-2 text-[15px] font-medium underline underline-offset-4';
const note = 'text-[15px] leading-[1.4] text-fg-muted';
const date = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-hair-strong pt-3">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** One kind of trophy inside the Trophies section. */
function Trophies({ title, data, children }: { title: string; data?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <h3 className="text-[15px] font-semibold text-fg-muted">{title}</h3>
      <ul data-history={data === 'history' || undefined}>{children}</ul>
    </div>
  );
}

function Banner({ champion, tier }: { champion: boolean; tier: string }) {
  return (
    <svg viewBox="0 0 16 22" className="h-[22px] w-4 shrink-0" aria-hidden="true">
      <path d="M1 1h14v20l-7-5-7 5z" fill={champion ? 'var(--vermilion)' : 'none'} stroke="var(--fg)" />
      <title>{tier}</title>
    </svg>
  );
}

function Account() {
  const refresh = useRefreshMe();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <Link to="/settings" className={`${TEXT_ACTION} -ml-2`}>
        Settings
      </Link>
    <button
      type="button"
      disabled={busy}
      className={`${TEXT_ACTION} disabled:no-underline disabled:opacity-50`}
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
    <div className="grid min-w-0 gap-6 px-4 py-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-10">
      <div className="flex flex-col items-start gap-3 lg:col-span-4">
        <p className="max-w-[34ch] text-[17px] leading-[1.4] lg:text-[20px]">
          Your mastery helix grows from the climbs you log. Banked sets, set banners and FA names collect here.
        </p>
        <Link to="/onboarding" className={`${TEXT_ACTION} -ml-2`}>
          Sign in
        </Link>
      </div>
      <div className="min-w-0 lg:col-span-8">
        <MasteryHelix mastery={OPEN_MASTERY} />
      </div>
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

function DivisionIdentity({ div }: { div: DivisionProfile }) {
  const cur = divisionMeta(div.floor);
  const peak = divisionMeta(div.maxFloor);
  const nextTier = DIVISION_META[Math.min(DIVISION_META.length - 1, div.maxFloor + 1)]!;
  const isDark = peak.dark;

  return (
    <div
      data-division-card
      className="flex flex-col gap-3 rounded-2xl p-3.5"
      style={{
        ...divisionFrameStyle(peak, div.maxFloor >= 8 ? 2 : 1.5),
        color: isDark ? '#F5F4FA' : 'var(--fg)',
      }}
    >
      <div className="flex items-center gap-3.5">
        <DivisionCrest floor={div.maxFloor} size={58} animated canvasFx />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[17px] leading-tight font-bold">{cur.name} division</span>
            {div.rank != null && (
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                style={{
                  background: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)',
                }}
              >
                #{div.rank}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[12px] tabular-nums" style={{ opacity: 0.82 }}>
            Peak {peak.name}
            {div.promotions > 0 ? ` · ${div.promotions} up` : ''}
            {div.podiums > 0 ? ` · ${div.podiums} podiums` : ''}
            {div.totalPlayers > 0 ? ` · ${div.floorPlayers}/${div.totalPlayers} climbers` : ''}
          </p>
        </div>
      </div>

      <p className="text-[12px]" style={{ opacity: 0.8 }}>
        {div.maxFloor < DIVISION_META.length - 1
          ? `Next division: ${nextTier.name}`
          : 'Top division reached'}
      </p>

      {/* All 9 tiers at a glance */}
      <div data-division-ladder className="grid grid-cols-9 gap-1 pt-0.5" aria-label="Division ladder unlocks">
        {DIVISION_META.map((t) => {
          const unlocked = t.floor <= div.maxFloor;
          const isCurrent = t.floor === div.floor;
          return (
            <div
              key={t.id}
              title={t.name}
              className="flex flex-col items-center gap-0.5"
            >
              <DivisionCrest floor={t.floor} size={25} animated={false} locked={!unlocked} />
              <span
                className="h-1 w-3 rounded-full"
                style={{ background: isCurrent ? (divisionGradientCss(t) ?? t.accent) : unlocked ? `${t.accent}55` : 'transparent' }}
                aria-hidden="true"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Signed({ name, tier, provisional, profile, grade, ink }: { name: string; tier: string; provisional: boolean; profile: Profile; grade: GradeBadge; ink: InkId }) {
  const { level, xpToNext, titles, banners, faNames, faRights, history, division } = profile;
  const lvl = levelSentence(tier, provisional, level, xpToNext);
  const mastery = useMemo(() => helixFromProfile(profile), [profile]);
  return (
    <div className="grid min-w-0 gap-6 px-4 py-5 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-6 lg:px-8 lg:py-8">
      <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
        <p className="text-[28px] leading-[1.1] font-semibold">{name}</p>
        {/* Grade badge, as Kaya's Climbing Level: the grade you send consistently, then your hardest. */}
        <p className="flex items-baseline gap-3 text-[17px]">
          <span data-grade-badge className="rounded-sm border border-hair-strong px-2 font-semibold tabular-nums">
            {grade.consistent == null ? 'New' : `V${grade.consistent}`}
          </span>
          {grade.hardest != null && (
            <span data-grade-hardest className="text-fg-muted">
              Hardest V{grade.hardest}
            </span>
          )}
        </p>
        <p data-level className="text-[17px] leading-[1.4] tabular-nums">
          {lvl.lead}
          {lvl.next && (
            <>
              {' '}
              <span data-xp>{lvl.next}</span>
              {lvl.rest}
            </>
          )}
        </p>
        <p data-titles className="text-[17px] leading-[1.4]">
          {titlesLine(titles)}
        </p>
        <WeekSummary enabled />
        {division && <DivisionIdentity div={division} />}
        <div className="hidden pt-2 lg:block">
          <Account />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
        <MasteryHelix mastery={mastery} />
      </div>

      <div className="flex flex-col gap-3 lg:col-span-12">
        <Section title="Your ink">
          <InkPicker current={ink} />
        </Section>
      </div>

      {faRights.length > 0 && (
        <div className="flex flex-col gap-3 lg:col-span-12">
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
        </div>
      )}

      {/* Strava's activity list, then the trophy case; empty trophy kinds stay out of the way. */}
      <div className="grid gap-6 lg:col-span-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Section title="Sessions">
            <SessionsSection enabled />
          </Section>
        </div>
        <div className="lg:col-span-5">
          <Section title="Trophies">
            {faNames.length === 0 && banners.length === 0 && history.length === 0 ? (
              <p data-trophies-empty className="text-[15px] leading-[1.4]">
                No trophies yet. First ascents you name, set banners and banked sets show up here.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {faNames.length > 0 && (
                  <Trophies title="FA names">
                    {faNames.map((f) => (
                      <li key={f.climbId} className="flex items-baseline justify-between gap-3 border-t border-hair py-2">
                        <span className="text-[17px] font-semibold">{f.name}</span>
                        <span className={note}>{f.wall}</span>
                      </li>
                    ))}
                  </Trophies>
                )}
                {banners.length > 0 && (
                  <Trophies title="Set banners">
                    {banners.map((b) => (
                      <li key={`${b.setId}:${b.tier}`} className="flex items-center gap-3 border-t border-hair py-2">
                        <Banner champion={b.champion} tier={b.tier} />
                        <span className="text-[15px]">
                          {b.wall}, {sentenceCase(b.tier)}
                        </span>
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
                      <li key={`${h.setId}:${h.tier}`} className="flex min-h-11 items-center gap-3 border-t border-hair py-1">
                        <span className="text-[15px]">
                          {h.wall}, {sentenceCase(h.tier)}
                        </span>
                        <span className="ml-auto text-[15px] tabular-nums">{h.xp} XP</span>
                        {h.recap ? (
                          <a
                            href={`/api/recap/${encodeURIComponent(h.setId)}`}
                            target="_blank"
                            rel="noreferrer"
                            data-recap-link
                            aria-label={`Recap card, ${h.wall} ${sentenceCase(h.tier)}`}
                            className={`${TEXT_ACTION} self-auto`}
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
        </div>
      </div>

      <div className="lg:hidden">
        <Account />
      </div>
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
      </div>
    );
  } else if (profile.isError) body = <Retry what="your profile" onRetry={() => void profile.refetch()} />;
  else if (!profile.data) body = <p className={`${note} p-4`} aria-busy="true">Reading your profile.</p>;
  else body = <Signed name={user.displayName} tier={user.tier.tier} provisional={user.tier.provisional} profile={profile.data} grade={user.grade} ink={user.ink ?? defaultInk(user.id)} />;

  return (
    <Frame title="You" action={<InboxBell />}>
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
