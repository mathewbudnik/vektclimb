// First run: which gym do you climb at? Shown once no gym is remembered, at most twice. Map-first: a glass sheet with the
// gyms as kit rows and Not now as a quiet glass pill.
import { PLAYABLE_GYMS, isGymSlug, type GymSlug } from '@vekt/shared';
import { useRouterState } from '@tanstack/react-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { deepest, subscribeDepth } from '../design/depth';
import { SheetRow, SheetRows } from '../design/sheetKit';
import { sheetOf } from '../mapfirst/routes';
import { postHomeGym, useMe } from '../session';
import { GLASS_TAP, useSprayGlass } from '../spray/glass';
import { gymFromUrl, useGym } from './GymContext';
import { bumpAskCount, readAskCount, readGym, readWelcomed } from './storage';

const MAX_ASKS = 2;
/** Something over the map reports depth: a yes or no, so a sheet's drag doesn't draw this again each frame. */
const anyDepth = () => deepest() > 0;

export function GymFirstRun() {
  const { setGym } = useGym();
  const me = useMe();
  const named = useRouterState({ select: (s) => gymFromUrl(s.location.pathname, s.location.search) });
  // Onboarding asks for the gym itself, as its first full-screen step. The welcome poster leads straight there.
  const onOnboarding = useRouterState({ select: (s) => s.location.pathname === '/onboarding' || s.location.pathname === '/welcome' });
  const [open, setOpen] = useState(() => named === null && readGym() === null && readAskCount() < MAX_ASKS);
  // The switch, read once; with it on this also puts on the glass taps' haptic, so Not now (GLASS_TAP) is not dead to the touch on a cold start.
  const glass = useSprayGlass();
  // Map-first: never over a sheet (the HUD's sheetUp), a menu or the zone card (the depth that dims the map). It waits
  // and asks once the bare map is back.
  const sheetUp = useRouterState({ select: (s) => sheetOf(s.location.pathname) !== null });
  const layered = useSyncExternalStore(subscribeDepth, anyDepth, anyDepth);
  const busy = glass && (sheetUp || layered);
  // The account already answered on another device (playtest 27 Nov #9): take its gym and don't ask again.
  const saved = me.data?.homeGym;
  const known = isGymSlug(saved) ? saved : null;
  useEffect(() => {
    if (!open || !known) return;
    setGym(known);
    setOpen(false);
  }, [open, known, setGym]);
  // Wait for the session before asking, so a signed-in climber with a gym never sees the question flash up.
  // A gym remembered since mount (picked in onboarding) closes the question for good.
  // A new signed-out visitor sees the welcome poster first (router.tsx WelcomeGate); the question waits until they are past it.
  if (onOnboarding || busy || !open || known || me.isPending || readGym() !== null || (me.data === null && named === null && !readWelcomed())) return null;

  const choose = (slug: GymSlug) => {
    setGym(slug);
    if (me.data) void postHomeGym(slug).catch(() => {});
    setOpen(false);
  };
  const dismiss = () => {
    bumpAskCount(); // Silver Street holds as the default; it is not stored, so the question can come once more.
    setOpen(false);
  };

  if (glass)
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 lg:items-center">
        <section role="dialog" aria-modal="true" aria-labelledby="gym-ask" className="vekt-glass-sheet w-full max-w-[480px] rounded-t-[34px] pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:rounded-[30px]">
          <h2 id="gym-ask" className="type-title px-5">Which gym do you climb at?</h2>
          <SheetRows>
            {PLAYABLE_GYMS.map((g) => (
              <SheetRow key={g.slug} title={g.name} onTap={() => choose(g.slug)} data={`gym-${g.slug}`} />
            ))}
          </SheetRows>
          <div className="mt-4 flex justify-center">
            <button type="button" onClick={dismiss} className={GLASS_TAP}>
              Not now
            </button>
          </div>
        </section>
      </div>
    );
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-fg/40 lg:items-center">
      <section role="dialog" aria-modal="true" aria-labelledby="gym-ask" className="w-full max-w-[440px] rounded-t-2xl border border-hair-strong bg-tile px-4 pt-5 pb-4 lg:rounded-2xl">
        <h2 id="gym-ask" className="text-[22px] leading-[1.2] font-semibold">Which gym do you climb at?</h2>
        <ul className="mt-4 flex flex-col gap-2">
          {PLAYABLE_GYMS.map((g) => (
            <li key={g.slug}>
              <button type="button" onClick={() => choose(g.slug)} className="vekt-press flex min-h-11 w-full items-center rounded-lg border border-hair-strong px-4 text-left text-[17px] font-semibold">
                {g.name}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={dismiss} className="vekt-press mt-2 min-h-11 w-full text-[15px] text-fg-muted">
          Not now
        </button>
      </section>
    </div>
  );
}
