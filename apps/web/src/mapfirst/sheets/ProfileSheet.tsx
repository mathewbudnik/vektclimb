// The map-first profile sheet (a registry path the shell's sheet host renders over the map). No `userId`: your own
// profile, which is the You sheet itself (owner 2026-12-15: /profile and the You button show the same sheet; YouSheet
// renders this with name "you"): level and XP, the numbers, the last 8 weeks, the Climber DNA helix, then Projects,
// Sessions, Feed, Inbox and Settings. With a `userId` (/climber/$id): that climber's, with Follow. Sessions and a
// session open inside this same sheet, with Back. Render it at the screen root inside <AnimatePresence>
// (design/sheetKit.tsx GlassSheet). The insides are you/ProfilePage.tsx and you/SheetPages.tsx.
import type { Detent } from '../../design/sheetKit';
import { inviteCodeIn } from '../../crew/copy';
import { TERRITORY_GAME } from '../../territoryGame';
import { SheetPages } from '../../you/SheetPages';

export function ProfileSheet({ userId, onClose, detent = 'full', name = 'profile' }: { userId?: string; onClose: () => void; detent?: Detent; name?: string }) {
  // A crew's invite link (/you?join=CODE) opens the You sheet on the crew page.
  const code = TERRITORY_GAME && userId === undefined ? inviteCodeIn(window.location.search) : null;
  return <SheetPages name={name} first={{ kind: 'profile', userId }} then={code ? { kind: 'crew', code } : undefined} startDetent={detent} onClose={onClose} />;
}
