import { Link, Navigate } from '@tanstack/react-router';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { BrandMark } from '../design/BrandMark';
import { HOUSE_CURVE, POP_CURVE } from '../design/curves';
import { pressScale, usePress } from '../design/press';
import { writeWelcomed } from '../gym/storage';
import { mapFirstOn } from '../map/mapFirst';
import { useMe } from '../session';

// The poster's two buttons with the glass kit's press (design/press.ts): the left one glass over the photo, the right
// one the poster's bright pill. Both grow under the finger and spring back past their size when let go. The onboarding
// steps use the same two.

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/** The kit's press on any element: the scale it animates to and the pointer handlers that drive it. */
function usePressMotion() {
  const p = usePress();
  const reduced = useReducedMotion() ?? false;
  return {
    p,
    motion: { 'data-pressed': p.state !== 'up' || undefined, animate: { scale: pressScale(p.state, reduced) }, transition: p.state === 'up' ? POP_CURVE : HOUSE_CURVE, ...p.handlers },
  };
}

/**
 * The bright pill as a button: a step's one main action (`type="submit"` in a form). Disabled, it goes quiet and
 * see-through with dim text: the white pill at half opacity read as a lit lilac button on the indigo wash.
 */
export function PosterButton({
  children,
  type = 'button',
  disabled,
  onTap,
  className = '',
}: {
  children: ReactNode;
  type?: 'button' | 'submit';
  disabled?: boolean;
  onTap?: () => void;
  className?: string;
}) {
  const { p, motion: m } = usePressMotion();
  return (
    <motion.button
      type={type}
      disabled={disabled}
      {...m}
      onClick={p.guardClick(() => onTap?.())}
      className={`vekt-poster-bright inline-flex h-[50px] cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-[16px] font-semibold disabled:cursor-default disabled:border-white/20 disabled:bg-white/15 disabled:text-white/60 disabled:shadow-none ${focus} ${className}`}
    >
      {children}
    </motion.button>
  );
}

/**
 * Glass over the photo, as a button: the mock-up's own glass for a photo (tokens.css .vekt-glass-photo) with the kit's
 * press. The kit's Liquid Glass lens saturates what it refracts, which on the indigo wash reads as a lit purple button.
 */
export function PosterGlassButton({
  children,
  type = 'button',
  disabled,
  onTap,
  describedBy,
  className = '',
}: {
  children: ReactNode;
  type?: 'button' | 'submit';
  disabled?: boolean;
  onTap?: () => void;
  /** The id of the line that explains a failure (aria-describedby). */
  describedBy?: string;
  className?: string;
}) {
  const { p, motion: m } = usePressMotion();
  return (
    <motion.button
      type={type}
      disabled={disabled}
      aria-describedby={describedBy}
      {...m}
      onClick={p.guardClick(() => onTap?.())}
      className={`vekt-glass-photo inline-flex h-[50px] cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-[16px] font-semibold disabled:cursor-default disabled:opacity-50 ${focus} ${className}`}
    >
      {children}
    </motion.button>
  );
}

/** The same glass around a link (a pill or the round Close): the press is the wrapper's, the click the link's. */
export function PosterGlassLink({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { motion: m } = usePressMotion();
  return (
    <motion.span {...m} className={`vekt-glass-photo flex rounded-full ${className}`}>
      {children}
    </motion.span>
  );
}

/** "Get started": the bright pill around a link; the press is the wrapper's, the click the link's. */
function GetStarted() {
  const { motion: m } = usePressMotion();
  return (
    <motion.span {...m} className="vekt-poster-bright flex h-[50px] flex-1 rounded-full">
      <Link
        to="/onboarding"
        state={{ fromWelcome: true } as never}
        data-welcome-start
        className={`flex size-full items-center justify-center rounded-full px-3 text-[15px] font-semibold whitespace-nowrap ${focus}`}
      >
        Get started
      </Link>
    </motion.span>
  );
}

/**
 * The VEKT word's 3D side (owner, 2026-12-18, picked from a picture): 14 px down and to the right, fading from the
 * app icon's bright pink side to dark plum. Half-pixel steps keep the slanted edges smooth.
 */
const WORD_DEPTH = 14;
const WORD_SIDE = Array.from({ length: WORD_DEPTH * 2 }, (_, i) => {
  const at = (i + 1) / 2;
  return `${at}px ${at}px 0 color-mix(in srgb, #5A0F44 ${((at / WORD_DEPTH) * 100).toFixed(1)}%, #E0559F)`;
}).join(', ');

/**
 * The signed-out welcome poster (halftone round 2, variant 1: one full-bleed halftone photo, the VEKT word in 3D,
 * one line of copy, two buttons, the left one glass). "Get started" opens the sign-up steps; "I have an account" opens
 * onboarding's sign-in only (Onboarding.tsx accountFlow).
 * A new visitor is sent here once from the front door (router.tsx WelcomeGate); showing it marks this device as welcomed.
 * "Look at the map first" keeps the signed-out map one tap away, as it was before the poster. With the map-first switch
 * on, the line is the mock-up's (the flick is how the map logs), and "Look at the map
 * first" is a quiet glass pill.
 */
export function WelcomeScreen() {
  const me = useMe();
  useEffect(writeWelcomed, []);
  const [mapFirst] = useState(mapFirstOn);
  // Signed in already: there is nothing to welcome.
  if (me.data) return <Navigate to="/" replace />;
  return (
    <div data-welcome className="fixed inset-0 z-40 overflow-hidden text-white">
      <div aria-hidden className="vekt-photo vekt-photo-poster absolute inset-0" data-photo="hand-crimp">
        <i />
      </div>
      <div className="absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-[520px] flex-col px-[18px] pb-[max(env(safe-area-inset-bottom),14px)] lg:mx-0 lg:pb-12 lg:pl-12">
        <h1 className="-ml-2 mb-4">
          <BrandMark className="ml-2 h-[104px]">
            <span className="block text-[150px] leading-[0.9] font-extralight tracking-[-0.06em]" style={{ textShadow: WORD_SIDE }}>
              VEKT
            </span>
          </BrandMark>
        </h1>
        {/* Map-first: the mock-up's .foot p, max-width 300px. */}
        <p className={`mb-[22px] text-[15px] leading-[1.4]${mapFirst ? ' max-w-[300px]' : ''}`}>
          Log every climb at your gym from the map.{mapFirst && ' Hold a climb, slide, let go.'}
        </p>
        <div className="flex gap-2">
          <PosterGlassLink className="h-[50px] flex-1">
            <Link
              to="/onboarding"
              search={{ account: 1 } as never}
              state={{ fromWelcome: true } as never}
              data-welcome-signin
              className={`flex size-full items-center justify-center rounded-full px-3 text-[15px] font-semibold whitespace-nowrap ${focus}`}
            >
              I have an account
            </Link>
          </PosterGlassLink>
          <GetStarted />
        </div>
        {mapFirst ? (
          // A tertiary action: a quiet glass pill, smaller than the two above; 46 px with the glass's 1 px rim, so the link is 44.
          <PosterGlassLink className="mt-2.5 h-[46px] self-center">
            <Link to="/" replace data-welcome-skip className={`flex size-full items-center justify-center rounded-full px-5 text-[15px] font-medium whitespace-nowrap ${focus}`}>
              Look at the map first
            </Link>
          </PosterGlassLink>
        ) : (
          <Link to="/" replace data-welcome-skip className="vekt-press mt-2 flex min-h-11 items-center justify-center self-center px-4 text-[15px] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-white">
            Look at the map first
          </Link>
        )}
      </div>
    </div>
  );
}
