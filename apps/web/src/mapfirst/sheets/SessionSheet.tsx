// The map-first session sheet (a registry path the shell's sheet host renders over the map, /session/$id): the one
// session screen (feed/glass/SessionView.tsx), which the feed sheet and the You sheet's sessions push too. Who climbed it
// (a tap goes to their profile, /climber/$id), the numbers and fist bumps, the climbs as rows with the grade in the hold
// colour (your own with Edit and Delete), the comments, and More with the private switch, Report and Block. Render it at
// the screen root inside <AnimatePresence> (design/sheetKit.tsx GlassSheet).
import type { Detent } from '../../design/sheetKit';
import { SheetPages } from '../../you/SheetPages';

export function SessionSheet({ sessionId, onClose, detent = 'half' }: { sessionId: string; onClose: () => void; detent?: Detent }) {
  return <SheetPages name="session" first={{ kind: 'session', id: sessionId }} startDetent={detent} onClose={onClose} />;
}
