import type { ReactNode } from 'react';

/**
 * Was Momentum's mark in the beta Momentum accents (owner, 2026-12-13). The accent choice is gone (2026-12-22), so it
 * renders `children` (VEKT's own word), or nothing. Kept because Welcome still wraps its word in it.
 */
export function BrandMark({ children = null }: { className?: string; children?: ReactNode }) {
  return <>{children}</>;
}
