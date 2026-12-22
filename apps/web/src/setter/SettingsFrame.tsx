// Settings and its pages (Colors, Tags, Users, Tasks...). On a phone they are one glass sheet over the gym's map, as
// Settings is on the climber side (owner 2026-12-20): Back goes to Settings, or to the screen outside it that opened the
// page, and Close goes to the map. On a computer each stays a full page beside the rail, where their forms have the room.
import { Outlet, useNavigate, useParams, useRouterState } from '@tanstack/react-router';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SHEET_PAGE_SPRING } from '../design/sheetKit';
import { BehindContext, SettingsContext } from './frame';
import { GymScreen } from './GymScreen';
import { Sheet } from './Sheet';
import { usePhone } from './usePhone';

export function SettingsFrame() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const from = useRouterState({ select: (s) => s.location.state.from });
  const navigate = useNavigate();
  const phone = usePhone();
  const reduced = useReducedMotion() ?? false;
  const [head, setHead] = useState<HTMLDivElement | null>(null);
  const root = pathname.replace(/\/$/, '') === `/setter/${slug}/manage`;
  const backTo = root ? null : (from ?? `/setter/${slug}/manage`);
  const slot = useMemo(() => ({ back: backTo ? { to: backTo, label: 'Back' } : undefined, sheet: phone, head }), [backTo, phone, head]);
  // Each page starts at its top.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    page.current?.closest('[data-sheet-body]')?.scrollTo(0, 0);
  }, [pathname]);
  if (!phone)
    return (
      <SettingsContext.Provider value={slot}>
        <Outlet />
      </SettingsContext.Provider>
    );
  return (
    <>
      <div inert aria-hidden="true">
        <BehindContext.Provider value={true}>
          <GymScreen />
        </BehindContext.Provider>
      </div>
      <Sheet label="Settings" header={<div ref={setHead} />} onClose={() => void navigate({ to: '/setter/$gym', params: { gym: slug } })}>
        <SettingsContext.Provider value={slot}>
          <motion.div ref={page} key={pathname} initial={reduced ? false : { opacity: 0, x: root ? -28 : 28 }} animate={{ opacity: 1, x: 0 }} transition={SHEET_PAGE_SPRING}>
            <Outlet />
          </motion.div>
        </SettingsContext.Provider>
      </Sheet>
    </>
  );
}
