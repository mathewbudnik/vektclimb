// The one main button of a screen or sheet (Save, Add, Strip), drawn at its foot from wherever it is written.
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The foot of the screen or sheet around this one. Undefined outside both; null until it is drawn. */
export const FootContext = createContext<HTMLElement | null | undefined>(undefined);

/**
 * The one main button, full width at the foot of its screen or sheet and always in the same place (owner 2026-12-20).
 * A submit button names its form (`form={id}`): it is drawn outside it. Outside a frame (a test's render) it stays
 * where it is written.
 */
export function BottomAction({ children }: { children: ReactNode }) {
  const foot = useContext(FootContext);
  if (foot === undefined) return <>{children}</>;
  return foot ? createPortal(children, foot) : null;
}
