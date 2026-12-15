// Stub from the map-first shell (2026-12-14): the sheet host opens this at /profile (yours, no userId) and at
// /climber/$id (that climber's). The profile sheet is built on its own branch and replaces this file; keep the export
// and its props (mapfirst/README.md).
import { useState } from 'react';
import { GlassSheet, SheetHeadButton, type Detent } from '../../design/sheetKit';

export function ProfileSheet({ userId, onClose }: { userId?: string; onClose: () => void }) {
  const [detent, setDetent] = useState<Detent>('half');
  const header = (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <h2 className="type-title min-w-0 flex-1 truncate">{userId ? 'Climber' : 'Profile'}</h2>
      <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  );
  return (
    <GlassSheet name="profile" detent={detent} setDetent={setDetent} onClose={onClose} header={header}>
      <p data-sheet-stub className="type-body mt-3 px-5 text-[#9A99A2]">
        Placeholder: this sheet is being built.
      </p>
    </GlassSheet>
  );
}
