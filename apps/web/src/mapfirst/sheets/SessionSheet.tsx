// The map-first session sheet (a registry path the shell's sheet host renders over the map, /session/$id): the one
// session screen (feed/glass/SessionView.tsx), which the feed sheet and the You sheet's sessions push too. Who climbed it
// (a tap goes to their profile, /climber/$id), the numbers and fist bumps, the climbs as rows with the grade in the hold
// colour (your own with Edit and Delete), the comments, and More with the private switch, Report and Block. Render it at
// the screen root inside <AnimatePresence> (design/sheetKit.tsx GlassSheet). It opens at full height, as it does pushed
// in the feed and You sheets: at half the kit's sheet keeps its last part below the screen, where the comments are (an
// inbox comment opens it here). Signed out or unfinished it opens at half, one line and a pill (you/SheetPages.tsx).
import type { Detent } from '../../design/sheetKit';
import { SheetPages } from '../../you/SheetPages';

export function SessionSheet({ sessionId, onClose, detent = 'full' }: { sessionId: string; onClose: () => void; detent?: Detent }) {
  return <SheetPages name="session" first={{ kind: 'session', id: sessionId }} startDetent={detent} onClose={onClose} />;
}
