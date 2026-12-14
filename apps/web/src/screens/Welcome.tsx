import { Link, Navigate } from '@tanstack/react-router';
import { BrandMark } from '../design/BrandMark';
import { useEffect } from 'react';
import { writeWelcomed } from '../gym/storage';
import { useMe } from '../session';

const pillBase = 'vekt-press inline-flex h-[50px] flex-1 items-center justify-center rounded-full px-2 text-[15px] font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/**
 * The signed-out welcome poster (halftone round 2, variant 1: one full-bleed halftone photo, the thin VEKT word,
 * one line of copy, two buttons, the left one glass). Both buttons open the existing sign-in steps.
 * A new visitor is sent here once from the front door (router.tsx WelcomeGate); showing it marks this device as welcomed.
 * "Look at the map first" keeps the signed-out map one tap away, as it was before the poster.
 */
export function WelcomeScreen() {
  const me = useMe();
  useEffect(writeWelcomed, []);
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
            <span className="block text-[150px] leading-[0.9] font-extralight tracking-[-0.06em]">VEKT</span>
          </BrandMark>
        </h1>
        <p className="mb-[22px] text-[15px] leading-[1.4]">Log every climb at your gym from the map.</p>
        <div className="flex gap-2">
          <Link to="/onboarding" data-welcome-signin className={`${pillBase} vekt-glass-photo`}>
            I have an account
          </Link>
          <Link to="/onboarding" data-welcome-start className={`${pillBase} vekt-poster-bright`}>
            Get started
          </Link>
        </div>
        <Link to="/" data-welcome-skip className="vekt-press mt-2 flex min-h-11 items-center justify-center self-center px-4 text-[15px] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-white">
          Look at the map first
        </Link>
      </div>
    </div>
  );
}
