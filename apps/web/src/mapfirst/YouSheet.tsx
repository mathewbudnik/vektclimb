// The You sheet (map-first): the dock's You pill opens it over the map at /you, and /profile shows the same sheet (owner
// 2026-12-15: one sheet, no Profile row and no second sheet with the same content). Its content is the halftone-map
// mock-up's You sheet (lab/halftone-map/R7.tsx YouSheet) with real data, built in you/ProfilePage.tsx: the header
// (initial, name, gym), level and XP, the three numbers, the last 8 weeks, the Climber DNA helix, then the rows Projects,
// Sessions, Feed and Inbox, and Settings in a group of its own. Signed out it opens at half height with one line and the
// Sign in pill. The profile sheet's chunk loads lazily (registry.ts), so the map's first paint does not wait for it.
import { ProfileSheet } from './registry';

export function YouSheet({ onClose }: { onClose: () => void }) {
  return <ProfileSheet name="you" onClose={onClose} />;
}
