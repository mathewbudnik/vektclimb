import { Link } from '@tanstack/react-router';
import { STYLE_NAMES, type Profile, type StyleName } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { NameIt } from '../profile/NameIt';
import { Ribbon } from '../profile/Ribbon';
import { useProfile } from '../profile/useProfile';
import { signOut, useMe, useRefreshMe } from '../session';

const ZERO: Profile['styles'] = { SLAB: 0, CRIMP: 0, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 };
const TITLE_AT = [10, 25, 50] as const;
const ROMAN = ['I', 'II', 'III'] as const;

const button = 'vekt-press vekt-display inline-flex h-11 items-center self-start px-4 text-[15px] tracking-[0.04em]';
const label = 'vekt-mono text-[11px] tracking-[0.08em] text-fg-muted lg:text-[12px]';
const pad2 = (n: number) => String(n).padStart(2, '0');
const date = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).toUpperCase();

function Section({ title, children, count }: { title: string; children: ReactNode; count?: number }) {
  return (
    <section className="flex flex-col gap-2 border-t border-hair-strong pt-3">
      <h2 className={`${label} flex justify-between`}>
        <span>{title}</span>
        {count !== undefined && <span>{pad2(count)}</span>}
      </h2>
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
        <text key={t} x={t * 5 - 2.5} y="24" textAnchor="end" fontSize="7.5" className="vekt-mono" fill="var(--fg)">
          {ROMAN[i]} {t}
        </text>
      ))}
      <title>{next ? `${next - points} to the next title` : 'All titles earned'}</title>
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
              <span className="vekt-display text-[22px] lg:text-[28px]">{name}</span>
              <span className="vekt-mono text-[12px] tracking-[0.06em]">
                {pad2(pts)} {total > 0 ? `// ${String(Math.round((pts / total) * 100)).padStart(2, '0')}%` : ''}
              </span>
            </button>
            {open && (
              <div data-style-detail className="flex flex-col gap-2 pb-3">
                <Ruler points={pts} />
                <p className="vekt-mono text-[11px] tracking-[0.06em] text-fg-muted">
                  {earned > 0 ? `${name} ${ROMAN[earned - 1]} EARNED // ` : ''}
                  {next ? `${next - pts} TO ${name} ${ROMAN[earned]}` : 'ALL TITLES EARNED'}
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
      className={`${button} border border-fg disabled:opacity-50`}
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
      SIGN OUT
    </button>
  );
}

function SignedOut() {
  return (
    <div className="grid gap-6 px-4 py-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-10">
      <div className="flex flex-col justify-end gap-3 lg:col-span-4">
        <p className="max-w-[34ch] text-[17px] leading-[1.4] lg:text-[20px]">
          Your ribbon draws itself from the climbs you log. Banked sets, Set Banners and FA names collect here.
        </p>
        <Link to="/onboarding" className={`${button} bg-fg text-bg`}>
          SIGN IN
        </Link>
      </div>
      <figure className="lg:col-span-8">
        <Ribbon points={ZERO} selected={null} onSelect={() => {}} />
        <figcaption className={`${label} mt-3`}>STYLE // RIBBON // LEVEL 0</figcaption>
      </figure>
    </div>
  );
}

function Retry({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" data-retry className="flex flex-col items-start gap-4 px-4 py-6 lg:px-8 lg:py-10">
      <p className="vekt-display text-[40px] leading-[0.9] lg:text-[64px]">SIGNAL LOST</p>
      <p className={label}>{what} // COULD NOT LOAD // TRY AGAIN</p>
      <button type="button" onClick={onRetry} className={`${button} bg-fg text-bg`}>
        RETRY
      </button>
    </div>
  );
}

function Signed({ name, tier, profile }: { name: string; tier: string; profile: Profile }) {
  const [selected, setSelected] = useState<StyleName | null>(null);
  const { level, xp, xpToNext, styles, titles, banners, faNames, faRights, history } = profile;
  return (
    <div className="grid gap-6 px-4 py-5 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-6 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3 lg:col-span-4">
        <p className={label}>{tier} // LEVEL</p>
        <div className="flex items-end gap-3">
          <span data-level className="vekt-display text-[112px] leading-[0.78] tracking-[-0.03em] lg:text-[200px]">
            {pad2(level)}
          </span>
          <div className="vekt-mono flex flex-col gap-1 pb-1 text-[11px] tracking-[0.08em] lg:text-[13px]">
            <span data-xp>{xp.toLocaleString('en-US')} XP</span>
            <span className="text-fg-muted">{xpToNext.toLocaleString('en-US')} TO LV {pad2(level + 1)}</span>
          </div>
        </div>
        <p className="vekt-display text-[28px] lg:text-[36px]">{name}</p>
        <div data-titles className="flex flex-wrap gap-1.5">
          {titles.length === 0 ? (
            <span className={label}>NO TITLES YET // SLAB I AT 10 SENDS</span>
          ) : (
            titles.map((t) => (
              <span key={t} className="vekt-mono border border-fg px-2 py-1 text-[11px] tracking-[0.08em]">
                {t}
              </span>
            ))
          )}
        </div>
        <div className="hidden pt-2 lg:block">
          <Account />
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:col-span-8">
        <figure>
          <Ribbon points={styles} selected={selected} onSelect={(s) => setSelected((cur) => (cur === s ? null : s))} />
          <figcaption data-ribbon-note className={`${label} mt-2`}>
            {STYLE_NAMES.every((n) => styles[n] === 0)
              ? profile.wallMap
                ? 'STYLE // RIBBON // LOG A SEND TO DRAW IT'
                : 'STYLES // AWAITING WALL MAP'
              : 'STYLE // RIBBON // BAND WIDTH = SHARE OF SENDS'}
          </figcaption>
        </figure>
        <StyleRows styles={styles} selected={selected} onSelect={setSelected} />
      </div>

      {faRights.length > 0 && (
        <div className="flex flex-col gap-3 lg:col-span-12">
          <Section title="FA // NAME YOUR FEATURE" count={faRights.length}>
            <ul className="grid gap-4 lg:grid-cols-2">
              {faRights.map((r) => (
                <li key={r.climbId} data-fa-right className="flex flex-col gap-2">
                  <p className="vekt-mono text-[12px] tracking-[0.06em]">
                    {r.wall.toUpperCase()} // FEATURE {r.grade} // FA YOURS
                  </p>
                  <NameIt climbId={r.climbId} label={`${r.wall} ${r.grade}`} />
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}

      <div className="grid gap-6 lg:col-span-12 lg:grid-cols-3">
        <Section title="FA NAMES" count={faNames.length}>
          {faNames.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">Be first to send a Feature and it is yours to name.</p>
          ) : (
            <ul>
              {faNames.map((f) => (
                <li key={f.climbId} className="flex items-baseline justify-between gap-3 border-t border-hair py-2">
                  <span className="vekt-display text-[22px]">{f.name.toUpperCase()}</span>
                  <span className="vekt-mono text-[11px] tracking-[0.06em] text-fg-muted">{f.wall.toUpperCase()}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="SET BANNERS" count={banners.length}>
          {banners.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">A banner is stitched for every tier you bank at NEW SET.</p>
          ) : (
            <ul>
              {banners.map((b) => (
                <li key={`${b.setId}:${b.tier}`} className="flex items-center gap-3 border-t border-hair py-2">
                  <Banner champion={b.champion} tier={b.tier} />
                  <span className="vekt-mono text-[12px] tracking-[0.06em]">
                    {b.wall.toUpperCase()} // {b.tier}
                  </span>
                  <span className="vekt-mono ml-auto text-[11px] tracking-[0.06em] text-fg-muted">
                    {b.champion ? 'CHAMPION // ' : ''}
                    {date(b.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="HISTORY" count={history.length}>
          {history.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">Banked sets appear here after NEW SET.</p>
          ) : (
            <ul data-history>
              {history.map((h) => (
                <li key={`${h.setId}:${h.tier}`} className="flex min-h-11 items-center gap-3 border-t border-hair py-1">
                  <span className="vekt-mono text-[12px] tracking-[0.06em]">
                    {h.wall.toUpperCase()} // {h.tier}
                  </span>
                  <span className="vekt-mono ml-auto text-[12px] tracking-[0.06em]">+{h.xp} XP</span>
                  {h.recap ? (
                    <a
                      href={`/api/recap/${encodeURIComponent(h.setId)}`}
                      target="_blank"
                      rel="noreferrer"
                      data-recap-link
                      aria-label={`Recap card, ${h.wall} ${h.tier}`}
                      className="vekt-press vekt-mono inline-flex min-h-11 items-center border-b border-fg text-[11px] tracking-[0.08em]"
                    >
                      RECAP
                    </a>
                  ) : (
                    <span className="vekt-mono text-[11px] whitespace-nowrap tracking-[0.08em] text-fg-muted">{date(h.at)}</span>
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
  if (me.isPending) body = <p className={`${label} p-4`} aria-busy="true">READING PROFILE</p>;
  else if (me.isError) body = <Retry what="PROFILE" onRetry={() => void me.refetch()} />; // a server error is not a sign-out
  else if (!user) body = <SignedOut />;
  else if (!complete) {
    body = (
      <div className="flex flex-col gap-4 px-4 py-6 lg:px-8">
        <Link to="/onboarding" className={`${button} bg-fg text-bg`}>
          FINISH PROFILE
        </Link>
      </div>
    );
  } else if (profile.isError) body = <Retry what="PROFILE" onRetry={() => void profile.refetch()} />;
  else if (!profile.data) body = <p className={`${label} p-4`} aria-busy="true">READING PROFILE</p>;
  else body = <Signed name={user.displayName} tier={`${user.tier.tier}${user.tier.provisional ? ' // PROVISIONAL' : ''}`} profile={profile.data} />;

  return (
    <Frame title="PROFILE">
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
