// Preview of the map-first gym sheet (mapfirst/sheets/GymSheet.tsx) for stills: /lab/preview/gym. The sheet over a plain
// dark page, from the real gym page, gym and spray requests. `?slug=` picks the gym (sst by default).
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { GymSheet } from '../../mapfirst/sheets/GymSheet';

const startSlug = (): string => new URLSearchParams(window.location.search).get('slug') ?? 'sst';

export default function GymSheetPreview() {
  const [open, setOpen] = useState(true);
  const [slug] = useState(startSlug);
  const [wall, setWall] = useState<string | null>(null);
  return (
    <div data-gym-preview data-gym-closed={!open || undefined} data-gym-wall={wall ?? undefined} className="fixed inset-0 overflow-hidden bg-[#121214] text-[#F2F2F3]">
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className="type-label m-5 text-[#C9C8CE]">
          Open the gym sheet
        </button>
      )}
      <AnimatePresence>{open && <GymSheet key={slug} slug={slug} onClose={() => setOpen(false)} onWall={setWall} />}</AnimatePresence>
    </div>
  );
}
