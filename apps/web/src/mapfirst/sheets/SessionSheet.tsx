// The map-first session sheet (2026-12-14, a registry path the shell's sheet host renders over the map): one session's
// day and gym, its numbers and fist bumps, and its climbs as rows with the grade in the hold colour. The climber's row
// opens their profile inside this same sheet, with Back. Render it at the screen root inside <AnimatePresence>
// (design/sheetKit.tsx GlassSheet). The insides are sessions/SessionSheetPage.tsx.
import type { Detent } from '../../design/sheetKit';
import { SheetPages } from '../../you/SheetPages';

export function SessionSheet({ sessionId, onClose, detent = 'half' }: { sessionId: string; onClose: () => void; detent?: Detent }) {
  return <SheetPages name="session" first={{ kind: 'session', id: sessionId }} startDetent={detent} onClose={onClose} />;
}
