// The map-first profile sheet (2026-12-14, a registry path the shell's sheet host renders over the map). No `userId`:
// your own profile (level and XP, the numbers, the last 8 weeks, the Climber DNA helix, stats, grades, sessions); with
// one: that climber's, with Follow. A session row opens the session inside this same sheet, with Back. Render it at the
// screen root inside <AnimatePresence> (design/sheetKit.tsx GlassSheet). The insides are you/ProfilePage.tsx.
import type { Detent } from '../../design/sheetKit';
import { SheetPages } from '../../you/SheetPages';

export function ProfileSheet({ userId, onClose, detent = 'full' }: { userId?: string; onClose: () => void; detent?: Detent }) {
  return <SheetPages name="profile" first={{ kind: 'profile', userId }} startDetent={detent} onClose={onClose} />;
}
