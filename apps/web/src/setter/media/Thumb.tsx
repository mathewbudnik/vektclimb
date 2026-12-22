// A square photo thumbnail that opens the photo full screen, and the full-screen viewer itself.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SetterMediaItem } from '@vekt/shared';
import { apiUrl } from '../../beta/useBeta';
import { RemixIcon } from '../../design/remixIcons';

type Props = { item: SetterMediaItem; label: string; className?: string };

export function Thumb({ item, label, className = 'size-20' }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${className} shrink-0 cursor-pointer overflow-hidden rounded-[12px] bg-white/[0.06]`} aria-label={`Open ${label}`} onClick={() => setOpen(true)}>
        <img src={apiUrl(item.url)} alt="" loading="lazy" className="size-full object-cover" />
      </button>
      {/* Portalled: a thumb sits inside the finish sheet, whose panel would otherwise hold the fixed viewer. */}
      {open && createPortal(<Viewer item={item} label={label} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

export function Viewer({ item, label, onClose }: { item: SetterMediaItem; label: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-50 flex items-center justify-center bg-black/90" onClick={onClose}>
      <img src={apiUrl(item.url)} alt={label} className="max-h-full max-w-full object-contain" />
      <button type="button" aria-label="Close" className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-black/60 text-white" onClick={onClose}>
        <RemixIcon name="close" />
      </button>
    </div>
  );
}
