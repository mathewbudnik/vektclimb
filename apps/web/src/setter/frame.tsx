// What a screen puts outside its own content, filled from inside it: the main button pinned at the foot of the screen or
// sheet (BottomAction), and, for the Settings pages, the sheet they sit in (SettingsFrame.tsx).
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';

/** The foot of the screen or sheet around this one. Undefined outside both; null until it is drawn. */
export const FootContext = createContext<HTMLElement | null | undefined>(undefined);

/**
 * The one main button (Save, Add, Strip), full width at the foot of its screen or sheet and always in the same place
 * (owner 2026-12-20). A submit button names its form (`form={id}`): it is drawn outside it. Outside a frame (a test's
 * render) it stays where it is written.
 */
export function BottomAction({ children }: { children: ReactNode }) {
  const foot = useContext(FootContext);
  if (foot === undefined) return <>{children}</>;
  return foot ? createPortal(children, foot) : null;
}

/** The place beside the screen's title for a round button its content fills (a list's + lives with the list's state). */
export const HeadContext = createContext<HTMLElement | null | undefined>(undefined);
export function HeadAction({ children }: { children: ReactNode }) {
  const head = useContext(HeadContext);
  if (head === undefined) return <>{children}</>;
  return head ? createPortal(children, head) : null;
}

/** Adding to a list: a round + beside the list's title, the same on every list (owner 2026-12-20). It opens a short form. */
export function AddButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <GlassButton lens={false} aria-label={label} title={label} disabled={disabled} onClick={onClick} className="size-11 shrink-0 disabled:pointer-events-none disabled:opacity-40">
      <RemixIcon name="add" className="size-6" />
    </GlassButton>
  );
}

/** The Settings pages' frame: where Back goes, and on a phone the head of the sheet they are drawn in. */
export type SettingsSlot = { back?: { to: string; label: string }; sheet: boolean; head: HTMLElement | null };
export const SettingsContext = createContext<SettingsSlot | null>(null);

declare module '@tanstack/history' {
  interface HistoryState {
    /** The screen a Settings page was opened from, when it was not Settings itself: Back returns there. */
    from?: string;
  }
}
