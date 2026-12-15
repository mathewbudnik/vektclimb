// The You sheet (map-first, owner 2026-12-14): the dock's You pill opens it over the map at /you. Copied from the
// halftone-map mock-up's YouSheet (lab/halftone-map/R7.tsx): the header (initial, name, gym, close) and the grouped
// rows, on the sheet kit, with real data. Level and XP stay (titles are removed, owner 2026-12-14). The numbers, the
// chart and the Climber DNA are on the profile sheet, one row down. Each row swaps this sheet for its own, so closing
// that one lands on the map.
import { accentFor, levelProgress } from '@vekt/shared';
import { useNavigate } from '@tanstack/react-router';
import { motion, useReducedMotion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { haptics } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { GlassSheet, GlassTile, SheetHeadButton, SheetRow, SheetRows, type Detent } from '../design/sheetKit';
import { SPRING_S, springEase } from '../design/spring';
import { useGym } from '../gym/GymContext';
import { useGameOn } from '../gym/useGameOn';
import { useInbox } from '../inbox/useInbox';
import { useProfile } from '../profile/useProfile';
import { useProjects } from '../projects/useProjects';
import { useMe } from '../session';

/** The gym-level turquoise (owner 2026-12-14), the one accent here, as on the You view. */
const ACCENT = accentFor('turquoise', 'medium');
const num = (n: number) => n.toLocaleString('en-US');

type To = '/profile' | '/feed' | '/projects' | '/inbox' | '/settings' | '/onboarding';

/** Level and XP: the level as a big number, the XP still to go, and how far through the level the climber is. */
function Level({ level, xp, xpToNext }: { level: number; xp: number; xpToNext: number }) {
  const reduced = useReducedMotion() ?? false;
  const p = Math.min(1, Math.max(0, levelProgress(xp)));
  return (
    <div data-you-level className="mt-5 px-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="type-number">{level}</div>
          <div className="type-caption mt-1.5 text-[#9A99A2]">Level</div>
        </div>
        <div className="text-right">
          <div data-xp className="text-[17px] font-semibold tabular-nums">{num(xp)} XP</div>
          <div className="type-caption mt-1.5 text-[#9A99A2] tabular-nums">{xpToNext > 0 ? `${num(xpToNext)} XP to level ${level + 1}` : 'Top level'}</div>
        </div>
      </div>
      <div role="progressbar" aria-label="Progress through this level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} className="mt-3 h-[6px] overflow-hidden rounded-full bg-white/[0.12]">
        {/* Fills once the sheet is up, on the house spring (design/spring.ts); in place with reduced motion. */}
        <motion.div
          className="h-full origin-left rounded-full"
          style={{ background: ACCENT }}
          initial={{ scaleX: reduced ? p : 0 }}
          animate={{ scaleX: p }}
          transition={reduced ? { duration: 0 } : { duration: SPRING_S, ease: springEase, delay: 0.25 }}
        />
      </div>
    </div>
  );
}

/** One plain line and the sheet's one filled action (sign in, finish the profile, try again). */
function Prompt({ text, action, onAction }: { text: string; action: string; onAction: () => void }) {
  return (
    <div className="mt-5 flex flex-col items-start gap-4 px-5">
      <p className="type-body max-w-[34ch] text-[#C9C8CE]">{text}</p>
      <GlassTile name="you-action" fill onTap={onAction} className="flex h-[50px] items-center justify-center rounded-full px-7 text-[16px] font-semibold">
        {action}
      </GlassTile>
    </div>
  );
}

export function YouSheet({ onClose }: { onClose: () => void }) {
  const [detent, setDetent] = useState<Detent>('full');
  const navigate = useNavigate();
  const { info } = useGym();
  const gameOn = useGameOn();
  const me = useMe();
  const user = me.data ?? null;
  const ready = user?.profileComplete === true;
  const profile = useProfile(ready && gameOn);
  const inbox = useInbox(ready);
  const projects = useProjects(ready);
  const unread = inbox.data?.unread ?? 0;
  // A row swaps this sheet for its own (a replace, so closing that one lands on the map).
  const go = (to: To) => {
    haptics.impactLight();
    void navigate({ to, replace: true });
  };
  const name = (ready && user?.displayName) || 'You';

  const header = (
    <div data-you-header className="flex items-center gap-3 px-5 pt-3 pb-1">
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#2E2E35] text-[17px] font-semibold">
        {ready ? name.trim().charAt(0).toUpperCase() : <RemixIcon name="you" className="size-5 text-[#C9C8CE]" />}
      </span>
      <span className="min-w-0 flex-1">
        <h2 className="type-title truncate text-[20px] leading-tight">{name}</h2>
        <span className="block truncate text-[14px] text-[#9A99A2]">{info.name}</span>
      </span>
      <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  );

  let body: ReactNode;
  if (me.isPending) body = <p className="type-body mt-5 px-5 text-[#9A99A2]" aria-busy="true">Loading</p>;
  else if (me.isError) body = <Prompt text="Couldn't load your profile." action="Try again" onAction={() => void me.refetch()} />;
  else if (!user) body = <Prompt text="Sign in to keep your sends, your projects and your profile." action="Sign in" onAction={() => go('/onboarding')} />;
  else if (!ready) body = <Prompt text="Finish your profile to log sends and see your profile." action="Finish profile" onAction={() => go('/onboarding')} />;
  else
    body = (
      <>
        {gameOn && profile.data && <Level level={profile.data.level} xp={profile.data.xp} xpToNext={profile.data.xpToNext} />}
        <SheetRows>
          <SheetRow title="Profile" data="you-profile" onTap={() => go('/profile')} />
          <SheetRow title="Feed" data="you-feed" onTap={() => go('/feed')} />
          <SheetRow title="Projects" value={projects.data ? String(projects.data.open.length) : undefined} data="you-projects" onTap={() => go('/projects')} />
          <SheetRow title="Inbox" value={unread > 0 ? String(unread) : undefined} data="you-inbox" onTap={() => go('/inbox')} />
        </SheetRows>
      </>
    );

  return (
    <GlassSheet name="you" detent={detent} setDetent={setDetent} onClose={onClose} header={header}>
      {body}
      <SheetRows>
        <SheetRow title="Settings" data="you-settings" onTap={() => go('/settings')} />
      </SheetRows>
    </GlassSheet>
  );
}
