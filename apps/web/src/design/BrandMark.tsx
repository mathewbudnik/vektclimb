import type { ReactNode } from 'react';
import { useAccent } from './accent';

/**
 * Momentum's mark, shown in the two Momentum accents (owner, 2026-12-13: "use the momentum logo for the demo version",
 * then "trace the logo don't use the background it should just be the outline"). public/brand/momentum-mark.svg is the
 * outline traced from the owner's image; here it is a mask filled with the text colour, so it is dark on light
 * surfaces and light on dark ones, and whatever is behind shows through the M and its two triangles.
 * In Pink or Indigo it renders `children` (VEKT's own word), or nothing. Give it a height; the width follows.
 */
const MASK = 'url(/brand/momentum-mark.svg) center / contain no-repeat';

export function BrandMark({ className = '', children = null }: { className?: string; children?: ReactNode }) {
  const [accent] = useAccent();
  if (accent !== 'momentum' && accent !== 'momentum-soft') return <>{children}</>;
  return <span data-brand="momentum" role="img" aria-label="Momentum" className={`block w-auto shrink-0 bg-current ${className}`} style={{ aspectRatio: '739 / 380', mask: MASK, WebkitMask: MASK }} />;
}
