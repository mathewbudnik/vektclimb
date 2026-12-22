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

export function PlainPage({ title, back = true, children, wide = false }: { title: ReactNode; back?: boolean; children?: ReactNode; wide?: boolean }) {
  // On a laptop the header and the content are one column in the middle of the window (D33); a phone is unchanged.
  const column = `lg:mx-auto ${wide ? 'lg:max-w-[880px]' : 'lg:max-w-[720px]'}`;
  return (
    <section data-plain-page className="relative flex min-h-0 flex-1 flex-col bg-bg">
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <header className={`sticky top-0 z-10 box-content flex min-h-14 items-center gap-3 bg-[linear-gradient(var(--bg)_60%,transparent)] px-3 pt-[env(safe-area-inset-top)] lg:box-border lg:px-6 ${column}`}>
          {back && <GlassBack />}
          <h1 className={`type-title min-w-0 flex-1 truncate ${back ? '' : 'px-2'}`}>{title}</h1>
        </header>
        <div className={`flex flex-col gap-5 px-5 pb-12 lg:px-8 ${column}`}>
          {children}
        </div>
      </div>
    </section>
  );
}
