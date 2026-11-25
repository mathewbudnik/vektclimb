import type { LayerStateDTO } from '@vekt/shared';
import { TIERS } from '@vekt/shared/tiers';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ditherFill } from '../design/patterns';
import { Frame } from '../design/Frame';
import { useGymLive } from '../live/useGymLive';
import { bandLabel, type TierName } from '../map/model';
import { useMe } from '../session';
import { pad2, sectorOf, tierTally } from '../stack/model';
import { Planes } from '../stack/Planes';
import { fetchGym } from './Map';
import { useState } from 'react';

const SLUG = 'sst';

/** Hairline position bar: four tier segments, your control % dithered into your own. */
function PositionBar({ tier, pct, focus }: { tier: TierName | undefined; pct: number; focus: TierName }) {
  return (
    <div className="flex flex-col gap-1.5" aria-hidden="true">
      <svg width="100%" height="14" className="block text-fg">
        <rect x="0.5" y="0.5" width="99.9%" height="13" fill="none" stroke="var(--hair-strong)" />
        {TIERS.map((t, i) => {
          const mine = t === tier;
          return (
            <g key={t}>
              <rect x={`${i * 25}%`} y="1" width="25%" height="12" fill={ditherFill('ink', mine ? 0.125 : 0.0625)} />
              {mine && <rect x={`${i * 25}%`} y="1" width={`${pct * 25}%`} height="12" fill={ditherFill('vermilion', 0.875)} />}
              {i > 0 && <line x1={`${i * 25}%`} y1="0" x2={`${i * 25}%`} y2="14" stroke="var(--fg)" />}
            </g>
          );
        })}
      </svg>
      <div className="vekt-mono grid grid-cols-4 text-[11px] tracking-[0.08em]">
        {TIERS.map((t) => (
          <span key={t} className={t === focus ? 'text-fg underline underline-offset-4' : 'text-fg-muted'}>
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

export function StackScreen() {
  const me = useMe();
  const gym = useQuery({ queryKey: ['gym', SLUG], queryFn: fetchGym, retry: 1 });
  const { layers } = useGymLive(SLUG);
  const [picked, setPicked] = useState<TierName | null>(null);

  const user = me.data ?? undefined;
  const myTier = user?.tier.tier;
  const focus = picked ?? myTier ?? 'BASE';
  const all: LayerStateDTO[] = [...layers.values()];
  const sector = user && myTier ? sectorOf(all, user.id, myTier) : { count: 0, best: 0 };
  const tally = tierTally(all, focus);
  const pct = Math.round(sector.best * 100);
  const signedOut = !me.isPending && !user;
  const bands = gym.data?.gym.config.tierBands ?? [];

  return (
    <Frame title="Divisions">
      <div className="absolute inset-0 grid grid-rows-[minmax(0,1fr)_auto] overflow-y-auto lg:grid-cols-12 lg:grid-rows-1 lg:overflow-hidden">
        <figure className="relative min-h-[300px] lg:order-2 lg:col-span-8 lg:col-start-5">
          {gym.data ? (
            <Planes gym={gym.data} layers={layers} meId={user?.id} myTier={myTier} focus={focus} onFocus={setPicked} />
          ) : (
            <p className="vekt-mono absolute bottom-4 left-4 text-[13px] tracking-[0.06em] text-fg-muted" aria-busy={gym.isPending || undefined}>
              {gym.isError ? 'SIGNAL LOST // RETRY FROM MAP' : 'PLOTTING SST // ISO 30°'}
            </p>
          )}
          <figcaption className="vekt-mono pointer-events-none absolute top-3 right-4 lg:top-auto lg:bottom-3 text-[11px] tracking-[0.08em] text-fg-muted lg:text-[12px]">
            TIERS // EXPLODED VIEW
          </figcaption>
        </figure>

        <div className="flex flex-col justify-end gap-4 border-t border-hair px-4 pt-4 pb-5 lg:order-1 lg:col-span-4 lg:border-t-0 lg:px-8 lg:pb-10">
          {signedOut ? (
            <>
              <p className="vekt-mono text-[11px] tracking-[0.08em] text-fg-muted lg:text-[13px]">CONTROL // {focus} {bandLabel(focus, bands)}</p>
              <Link
                to="/onboarding"
                className="vekt-display inline-flex min-h-11 items-center self-start border-b-2 border-fg pb-1 text-[40px] leading-[0.9] lg:text-[64px]"
              >
                SIGN IN TO HOLD A SECTOR
              </Link>
            </>
          ) : (
            <>
              <p className="vekt-mono text-[11px] tracking-[0.08em] text-fg-muted lg:text-[13px]">
                CONTROL // {myTier ?? '—'} {myTier ? bandLabel(myTier, bands) : ''}
              </p>
              <div className="flex items-end gap-3" aria-live="polite">
                <span data-numeral className="vekt-display text-[144px] leading-[0.78] tracking-[-0.03em] lg:text-[320px]">
                  {me.isPending ? '––' : sector.count === 0 ? '00' : pad2(pct)}
                </span>
                <div className="vekt-mono flex flex-col gap-1 pb-1 text-[11px] tracking-[0.08em] lg:pb-3 lg:text-[13px]">
                  <span>{sector.count === 0 ? '' : '% HELD'}</span>
                  <span data-sector>{me.isPending ? '' : `SECTOR ${pad2(sector.count)}`}</span>
                </div>
              </div>
            </>
          )}
          <div className="pt-2"><PositionBar tier={user ? myTier : undefined} pct={sector.best} focus={focus} /></div>
          <p data-tally className="vekt-mono text-[11px] tracking-[0.08em] text-fg-muted lg:text-[13px]">
            {focus} // HELD {pad2(tally.held)} · CONTESTED {pad2(tally.contested)} · FADING {pad2(tally.fading)}
          </p>
        </div>
      </div>
    </Frame>
  );
}
