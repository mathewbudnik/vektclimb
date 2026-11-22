import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { ditherFill } from '../design/patterns';
import { Frame } from '../design/Frame';
import { signOut, useMe, useRefreshMe } from '../session';
import { Lede, Stage } from './Stage';

const STYLES = ['SLAB', 'CRIMP', 'OVERHANG', 'COMPRESSION', 'DYNAMIC'] as const;

const W = 340;
const H = 300;
const TOP = 34;
const STEP = 58;
const HALF = 15; // half the band's width

/** Centerline of the not-yet-drawn ribbon: a slow S through the five style lanes. */
const spine = (y: number) => 238 + 52 * Math.sin((y / H) * Math.PI * 1.8 + 0.4);

/** STYLE // RIBBON before any climbs: labelled lanes and the ribbon's path, sketched but unfilled. */
function EmptyRibbon() {
  const ys = Array.from({ length: H / 6 + 1 }, (_, i) => i * 6);
  const left = ys.map((y) => `${(spine(y) - HALF).toFixed(1)},${y}`);
  const right = ys.map((y) => `${(spine(y) + HALF).toFixed(1)},${y}`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[560px] text-fg" role="img" aria-label="Empty style ribbon">
      <polygon points={[...left, ...right.reverse()].join(' ')} fill={ditherFill('ink', 0.125)} />
      {[left, right].map((edge, i) => (
        <polyline
          key={i}
          points={edge.join(' ')}
          fill="none"
          stroke="currentColor"
          strokeDasharray="3 4"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {STYLES.map((s, i) => {
        const y = TOP + i * STEP;
        return (
          <g key={s}>
            <line x1="0" y1={y + 6} x2={spine(y + 6) - HALF - 6} y2={y + 6} stroke="var(--hair-strong)" vectorEffect="non-scaling-stroke" />
            <text x="0" y={y} className="vekt-mono" fontSize="12" fill="var(--fg-muted)" letterSpacing="0.06em">
              {s}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const button = 'vekt-press vekt-display inline-flex h-11 items-center self-start px-4 text-[15px] tracking-[0.04em]';

/** Signed out: the way in. Signed in: name, tier and sign-out. */
function Account() {
  const me = useMe();
  const refresh = useRefreshMe();
  const [busy, setBusy] = useState(false);
  if (me.isPending) return null;
  if (!me.data) {
    return (
      <Link to="/onboarding" className={`${button} bg-fg text-bg`}>
        SIGN IN
      </Link>
    );
  }
  if (!me.data.profileComplete) {
    return (
      <Link to="/onboarding" className={`${button} bg-fg text-bg`}>
        FINISH PROFILE
      </Link>
    );
  }
  const { displayName, tier } = me.data;
  return (
    <div className="flex flex-col gap-3 border-t border-hair pt-3">
      <p className="vekt-display text-[28px] lg:text-[36px]">{displayName}</p>
      <p className="vekt-mono text-[12px] tracking-[0.06em]">
        {tier.tier}
        {tier.provisional ? ' // PROVISIONAL' : ''}
      </p>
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
    </div>
  );
}

export function ProfileScreen() {
  return (
    <Frame title="PROFILE">
      <Stage figure={<EmptyRibbon />} caption="STYLE // RIBBON // LEVEL 0">
        <Lede>Your ribbon draws itself from the climbs you log. Banked sets, Set Banners and FA names collect here.</Lede>
        <Account />
      </Stage>
    </Frame>
  );
}
