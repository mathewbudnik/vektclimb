// The sheets the host can open (README.md has the contract). Each loads on first use and at idle once the map is up,
// so the map's first paint does not wait for them.
import { lazy } from 'react';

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

export const ClimbSheet = lazy(() => load.climb().then((m) => ({ default: m.ClimbSheet })));
export const ZoneCard = lazy(() => load.zone().then((m) => ({ default: m.ZoneCard })));
export const ProfileSheet = lazy(() => load.profile().then((m) => ({ default: m.ProfileSheet })));
export const SessionSheet = lazy(() => load.session().then((m) => ({ default: m.SessionSheet })));
export const FeedSheet = lazy(() => load.feed().then((m) => ({ default: m.FeedSheet })));
export const ProjectsSheet = lazy(() => load.projects().then((m) => ({ default: m.ProjectsSheet })));
export const InboxSheet = lazy(() => load.inbox().then((m) => ({ default: m.InboxSheet })));
export const SettingsSheet = lazy(() => load.settings().then((m) => ({ default: m.SettingsSheet })));
export const GymSheet = lazy(() => load.gym().then((m) => ({ default: m.GymSheet })));

/** Warms every sheet's chunk; a failed fetch just means the first open loads it. */
export function preloadSheets(): void {
  for (const l of Object.values(load)) void l().catch(() => {});
}
