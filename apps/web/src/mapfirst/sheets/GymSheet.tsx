// The map-first gym sheet (2026-12-14, a registry path the shell's sheet host renders over the map): about one gym, from
// its page, the gym payload and its spray walls. Render it at the screen root inside <AnimatePresence> (design/sheetKit.tsx
// GlassSheet). The insides are gympage/GymSheetParts.tsx. `onWall`, when the host passes it, glides the map to a wall from
// its row; without it the wall and set rows are plain facts.
import { useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { GlassSheet, type Detent } from '../../design/sheetKit';
import { isGymSlug } from '@vekt/shared';
import { GymSwitchTitle } from '../../gym/GymPicker';
import { GymSheetBody, GymSheetHeader } from '../../gympage/GymSheetParts';

export function GymSheet({ slug, onClose, onWall }: { slug: string; onClose: () => void; onWall?: (wallId: string) => void }) {
  const router = useRouter();
  const [detent, setDetent] = useState<Detent>('half');
  const go = (href: string) => void router.navigate({ href });
  return (
    <GlassSheet name="gym" detent={detent} setDetent={setDetent} onClose={onClose} header={<GymSheetHeader slug={slug} onClose={onClose} title={isGymSlug(slug) ? <GymSwitchTitle slug={slug} /> : undefined} />}>
      <GymSheetBody slug={slug} go={go} onWall={onWall} />
    </GlassSheet>
  );
}
