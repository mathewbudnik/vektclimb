// A plain dark page for the screens that stay pages (the legal pages, delete account, restore, the admin queue, an
// unknown address): a glass Back over the top that fades the page under it, the title in the kit's title type, then the
// content. No hairline bar, no texture.
import { Link, useRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Glass, GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';

/** Back through history, or to the map when the page was opened directly. */
export function GlassBack() {
  const router = useRouter();
  return (
    <GlassButton aria-label="Back" radius={22} className="size-11" onClick={() => (window.history.length > 1 ? router.history.back() : void router.navigate({ to: '/' }))}>
      <RemixIcon name="arrowLeftS" className="size-6" />
    </GlassButton>
  );
}

/** A link as a glass capsule (Open the map). */
export function GlassLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Glass radius={25} className="inline-flex h-[50px] self-start rounded-full">
      <Link to={to} className="flex h-full items-center px-6 text-[16px] font-semibold text-fg no-underline">
        {children}
      </Link>
    </Glass>
  );
}

/**
 * A short message with its one way on, on a glass panel under the title (2026-12-18, audit rows
 * 37 and 40: Kaya and a signed-out spray page were bare text on a bare page). `action`: a GlassLink or a fill button.
 */
export function GlassNote({ children, action }: { children: ReactNode; action: ReactNode }) {
  return (
    <div data-glass-note className="vekt-glass-sheet flex w-full max-w-[440px] flex-col items-start gap-4 rounded-[28px] p-5">
      <div className="type-body max-w-[34ch] text-fg">{children}</div>
      {action}
    </div>
  );
}

export function PlainPage({ title, back = true, children, wide = false }: { title: ReactNode; back?: boolean; children?: ReactNode; wide?: boolean }) {
  return (
    <section data-plain-page className="relative flex min-h-0 flex-1 flex-col bg-bg">
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <header className="sticky top-0 z-10 box-content flex h-14 items-center bg-[linear-gradient(var(--bg)_60%,transparent)] px-3 pt-[env(safe-area-inset-top)] lg:px-6">
          {back && <GlassBack />}
        </header>
        <div className={`flex flex-col gap-5 px-5 pb-12 lg:px-8 ${wide ? 'lg:max-w-[880px]' : 'lg:max-w-[720px]'}`}>
          <h1 className="type-title">{title}</h1>
          {children}
        </div>
      </div>
    </section>
  );
}
