// The trophy case (first ascents you named, set banners, banked sets), shared by the You screen and the map-first Progress page.
import type { Profile } from '@vekt/shared';
import type { ReactNode } from 'react';

const note = 'text-[15px] leading-[1.4] text-fg-muted';
// One formatter for every date: toLocaleDateString builds a new one per call, which cost about 60 ms on a phone when You opened.
const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const date = (ms: number) => DATE.format(ms);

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

export function TrophyCase({ faNames, banners, history }: Pick<Profile, 'faNames' | 'banners' | 'history'>) {
  return faNames.length === 0 && banners.length === 0 && history.length === 0 ? (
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
  );
}
