import type { ReactNode } from 'react';
import { useAccent } from './accent';

/**
 * Momentum's logo on its amber plate, shown in the two Momentum accents (owner, 2026-12-13: "use the momentum logo
 * for the demo version"). The file is the owner's screenshot, cropped; it is low resolution until a proper file arrives.
 * In Indigo it renders `children` (VEKT's own word), or nothing.
 */
export function BrandMark({ className = '', children = null }: { className?: string; children?: ReactNode }) {
  const [accent] = useAccent();
  if (accent === 'indigo') return <>{children}</>;
  return <img data-brand="momentum" src="/brand/momentum-logo-amber.jpg" alt="Momentum" width={822} height={444} className={`w-auto rounded-2xl ${className}`} />;
}
