// The sheets the host can open (README.md has the contract). Each loads on first use and at idle once the map is up,
// so the map's first paint does not wait for them.
import { createElement, lazy, useState, type ComponentType } from 'react';
import { PARKED } from '../parked';

const load = {
  climb: () => import('../climbsheet/ClimbSheet'),
  zone: () => import('../climbsheet/ZoneCard'),
  profile: () => import('./sheets/ProfileSheet'),
  session: () => import('./sheets/SessionSheet'),
  feed: () => import('./sheets/FeedSheet'),
  projects: () => import('./sheets/ProjectsSheet'),
  inbox: () => import('./sheets/InboxSheet'),
  settings: () => import('./sheets/SettingsSheet'),
  gym: () => import('./sheets/GymSheet'),
};

/**
 * A sheet that loads on first use. Once its chunk is in, it renders straight away: React's lazy() waits a turn even for
 * a loaded module, and React then holds what comes after that wait back for 300 ms, so every sheet's first open sat
 * still for a third of a second (2026-12-19). The choice is made once per mount, so an open sheet never swaps.
 */
export function sheet<P extends object>(get: () => Promise<ComponentType<P>>): { Sheet: ComponentType<P>; warm: () => Promise<unknown> } {
  let ready: ComponentType<P> | null = null;
  const warm = () => get().then((C) => (ready = C));
  // React keeps a lazy's failed load for good, so a load that fails (signal gone) swaps in a new lazy for the next open.
  const fresh = (): ComponentType<P> =>
    lazy(() =>
      warm().then(
        (C) => ({ default: C }),
        (err: unknown) => {
          Lazy = fresh();
          throw err;
        },
      ),
    ) as unknown as ComponentType<P>;
  let Lazy = fresh();
  const Sheet = (props: P) => {
    const [C] = useState<ComponentType<P>>(() => ready ?? Lazy);
    return createElement(C, props);
  };
  return { Sheet, warm };
}

const climb = sheet(() => load.climb().then((m) => m.ClimbSheet));
const zone = sheet(() => load.zone().then((m) => m.ZoneCard));
const profile = sheet(() => load.profile().then((m) => m.ProfileSheet));
const session = sheet(() => load.session().then((m) => m.SessionSheet));
const feed = sheet(() => load.feed().then((m) => m.FeedSheet));
const projects = sheet(() => load.projects().then((m) => m.ProjectsSheet));
const inbox = sheet(() => load.inbox().then((m) => m.InboxSheet));
const settings = sheet(() => load.settings().then((m) => m.SettingsSheet));
const gym = sheet(() => load.gym().then((m) => m.GymSheet));

export const ClimbSheet = climb.Sheet;
export const ZoneCard = zone.Sheet;
export const ProfileSheet = profile.Sheet;
export const SessionSheet = session.Sheet;
export const FeedSheet = feed.Sheet;
export const ProjectsSheet = projects.Sheet;
export const InboxSheet = inbox.Sheet;
export const SettingsSheet = settings.Sheet;
export const GymSheet = gym.Sheet;

/** Warms the chunk of each sheet anyone can open (the feed only when it is not parked); a failed fetch just means the first open loads it. */
export function preloadSheets(): void {
  for (const s of [climb, zone, profile, settings, gym, ...(PARKED.feed ? [] : [feed])]) void s.warm().catch(() => {});
}

/** Warms the sheets only a signed-in climber opens, once someone is. */
export function preloadSignedInSheets(): void {
  for (const s of [session, projects, inbox]) void s.warm().catch(() => {});
}
