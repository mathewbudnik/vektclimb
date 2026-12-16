// Preview of the glass You sheet for stills: /lab/preview/you. The sheet the You button and /profile open (YouSheet is
// this ProfileSheet with the name "you"), over a plain page instead of the map. `?d=small|half|full` the starting height
// (it opens full, or half signed out). Data comes from the API as in the app (the capture script mocks it).
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { GlassTile, type Detent } from '../../design/sheetKit';
import { ProfileSheet } from '../../mapfirst/sheets/ProfileSheet';

const read = (): Detent | undefined => {
  const d = new URLSearchParams(window.location.search).get('d');
  return d === 'small' || d === 'half' || d === 'full' ? d : undefined;
};

export default function YouPreview() {
  const [detent] = useState(read);
  const [open, setOpen] = useState(true);
  return (
    <div data-you-preview data-closed={!open || undefined} className="fixed inset-0 overflow-hidden bg-[#121214] text-[#F2F2F3]">
      {!open && (
        <div className="grid h-full place-items-center">
          <GlassTile name="reopen" onTap={() => setOpen(true)} className="type-label flex h-[44px] items-center rounded-full px-6">
            Open again
          </GlassTile>
        </div>
      )}
      <AnimatePresence>{open && <ProfileSheet key="you" name="you" detent={detent} onClose={() => setOpen(false)} />}</AnimatePresence>
    </div>
  );
}
