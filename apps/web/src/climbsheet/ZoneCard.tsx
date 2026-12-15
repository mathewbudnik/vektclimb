// Stub from the map-first shell (2026-12-14): the sheet host opens this when a wall is held, out of what was held
// (`anchor`). The zone card is built on its own branch and replaces this file; keep the export and its props
// (mapfirst/README.md). Placement as lab/halftone-map/R7.tsx ZoneCard: above the anchor when there is room, else below.
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { createPortal } from 'react-dom';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { useGym } from '../gym/GymContext';
import '../design/glass.css';

const W = 256;
const H = 92;

export function ZoneCard({ wallId, anchor, onClose }: { wallId: string; anchor: DOMRect; onClose: () => void; onOpenClimb: (climbId: string) => void }) {
  const { slug } = useGym();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing, staleTime: 60_000 });
  const name = gym.data?.walls.find((w) => w.id === wallId)?.name ?? 'Zone';
  const left = Math.max(12, Math.min(window.innerWidth - W - 12, anchor.left + anchor.width / 2 - W / 2));
  const top = anchor.top > H + 70 ? anchor.top - H - 8 : anchor.bottom + 8;
  return createPortal(
    <>
      <div data-zone-scrim aria-hidden="true" className="fixed inset-0 z-50" onPointerDown={onClose} />
      <motion.div
        role="dialog"
        aria-label={name}
        data-zone-card={wallId}
        className="vekt-glass-menu fixed z-50 overflow-hidden rounded-[20px] px-4 py-3.5"
        style={{ left, top, width: W }}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
      >
        <p className="truncate text-[17px] font-semibold">{name}</p>
        <p data-sheet-stub className="type-caption mt-1.5 text-[#9A99A2]">
          Placeholder: the zone card is being built.
        </p>
      </motion.div>
    </>,
    document.body,
  );
}
