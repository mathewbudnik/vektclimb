import { Link } from '@tanstack/react-router';
import { STYLE_NAMES, type Profile, type StyleName } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { NameIt } from '../profile/NameIt';
import { Ribbon } from '../profile/Ribbon';
import { levelSentence, sendsLabel, sentenceCase, titlesLine } from '../profile/copy';
import { useProfile } from '../profile/useProfile';
import { signOut, useMe, useRefreshMe } from '../session';

const ZERO: Profile['styles'] = { SLAB: 0, CRIMP: 0, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 };
const TITLE_AT = [10, 25, 50] as const;
const ROMAN = ['I', 'II', 'III'] as const;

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

/** Next title for a style: the ruler marks 10 / 25 / 50 and fills to the player's points. */
function Ruler({ points }: { points: number }) {
  const next = TITLE_AT.find((t) => points < t);
  return (
    <svg viewBox="0 0 250 25" className="w-full max-w-[420px] text-fg" aria-hidden="true">
      {Array.from({ length: 50 }, (_, k) => (
        <line
          key={k}
          x1={k * 5 + 2.5}
          x2={k * 5 + 2.5}
          y1={TITLE_AT.includes((k + 1) as 10 | 25 | 50) ? 0 : 8}
          y2="16"
          stroke={k < points ? 'var(--vermilion)' : 'var(--hair-strong)'}
          strokeWidth={k < points ? 2 : 1}
        />
      ))}
      {TITLE_AT.map((t, i) => (
        <text key={t} x={t * 5 - 2.5} y="24" textAnchor="end" fontSize="7.5" fill="var(--fg)">
          {ROMAN[i]} {t}
        </text>
      ))}
      <title>{next ? `${next - points} more ${next - points === 1 ? 'send' : 'sends'} to the next title` : 'All titles earned'}</title>
    </svg>
  );
}

function StyleRows({ styles, selected, onSelect }: { styles: Profile['styles']; selected: StyleName | null; onSelect: (s: StyleName | null) => void }) {
  const total = STYLE_NAMES.reduce((s, n) => s + styles[n], 0);
  return (
    <ul className="flex flex-col" aria-label="Styles">
      {STYLE_NAMES.map((name) => {
        const open = selected === name;
        const pts = styles[name];
        const next = TITLE_AT.find((t) => pts < t);
        const earned = TITLE_AT.filter((t) => pts >= t).length;
        return (
          <li key={name} className="border-t border-hair">
            <button
              type="button"
              aria-expanded={open}
              data-style-row={name}
              onClick={() => onSelect(open ? null : name)}
              className="vekt-press flex min-h-11 w-full items-center justify-between gap-3 text-left"
            >
              <span className="text-[17px] font-semibold">{sentenceCase(name)}</span>
              <span className="text-[15px] tabular-nums">{sendsLabel(pts, total)}</span>
            </button>
            {open && (
              <div data-style-detail className="flex flex-col gap-2 pb-3">
                <Ruler points={pts} />
                <p className={note}>
                  {earned > 0 ? `${sentenceCase(name)} ${ROMAN[earned - 1]} earned. ` : ''}
                  {next ? `${next - pts} more ${next - pts === 1 ? 'send' : 'sends'} to ${sentenceCase(name)} ${ROMAN[earned]}.` : `All ${sentenceCase(name)} titles earned.`}
                </p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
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
    <button
      type="button"
      disabled={busy}
      className={`${TEXT_ACTION} -ml-2 disabled:no-underline disabled:opacity-50`}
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
  );
}

function SignedOut() {
  return (
    <div className="grid gap-6 px-4 py-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-10">
      <div className="flex flex-col justify-end gap-3 lg:col-span-4">
        <p className="max-w-[34ch] text-[17px] leading-[1.4] lg:text-[20px]">
          Your ribbon draws itself from the climbs you log. Banked sets, set banners and FA names collect here.
        </p>
        <Link to="/onboarding" className={`${TEXT_ACTION} -ml-2`}>
          Sign in
        </Link>
      </div>
      <figure className="lg:col-span-8">
        <Ribbon points={ZERO} selected={null} onSelect={() => {}} />
        <figcaption className={`${note} mt-3`}>Sign in and log a send to draw your ribbon.</figcaption>
      </figure>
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

function Signed({ name, tier, provisional, profile }: { name: string; tier: string; provisional: boolean; profile: Profile }) {
  const [selected, setSelected] = useState<StyleName | null>(null);
  const { level, xpToNext, styles, titles, banners, faNames, faRights, history } = profile;
  const lvl = levelSentence(tier, provisional, level, xpToNext);
  return (
    <div className="grid gap-6 px-4 py-5 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-6 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3 lg:col-span-4">
        <p className="text-[28px] leading-[1.1] font-semibold">{name}</p>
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
        <div className="hidden pt-2 lg:block">
          <Account />
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:col-span-8">
        <figure>
          <Ribbon points={styles} selected={selected} onSelect={(s) => setSelected((cur) => (cur === s ? null : s))} />
          <figcaption data-ribbon-note className={`${note} mt-2`}>
            {STYLE_NAMES.every((n) => styles[n] === 0)
              ? profile.wallMap
                ? 'Log a send to draw your ribbon.'
                : 'Styles appear once the gym has a wall map.'
              : 'Band width is your share of sends.'}
          </figcaption>
        </figure>
        <StyleRows styles={styles} selected={selected} onSelect={setSelected} />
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

      <div className="grid gap-6 lg:col-span-12 lg:grid-cols-3">
        <Section title="FA names">
          {faNames.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">No names yet. Be first to send a Feature and it is yours to name.</p>
          ) : (
            <ul>
              {faNames.map((f) => (
                <li key={f.climbId} className="flex items-baseline justify-between gap-3 border-t border-hair py-2">
                  <span className="text-[17px] font-semibold">{f.name}</span>
                  <span className={note}>{f.wall}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Set banners">
          {banners.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">No banners yet. You get one for each tier you bank when a new set goes up.</p>
          ) : (
            <ul>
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
            </ul>
          )}
        </Section>

        <Section title="History">
          {history.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">No banked sets yet. They appear here after a new set goes up.</p>
          ) : (
            <ul data-history>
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
            </ul>
          )}
        </Section>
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
  else body = <Signed name={user.displayName} tier={user.tier.tier} provisional={user.tier.provisional} profile={profile.data} />;

  return (
    <Frame title="Profile">
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
