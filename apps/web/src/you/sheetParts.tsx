// Small pieces the profile and session sheets share, in the halftone-map mock-up's sheet look (lab/halftone-map/R7.tsx,
// round 9 at glass strength g=2) on the sheet kit (design/sheetKit.tsx). The kit's SheetRow is always a button with a
// string title, so read-only rows and rows that lead with a grade squircle are drawn here in the same 50 / 60 px rows.
import { accentFor } from '@vekt/shared';
import { useRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { GlassTile, SheetHeadButton } from '../design/sheetKit';
import { squircleLook } from './profileSheet';

/** The gym-level turquoise (owner 2026-12-14): the one accent on You. */
export const ACCENT = accentFor('turquoise', 'medium');
/** The darker of the pair: a grade sent after tries, beside a flash in ACCENT. */
export const ACCENT_DEEP = accentFor('turquoise', 'top');

export const MUTED = '#9A99A2';
export const QUIET = '#77767E';

/** The first letter of a name in a plain round chip (R7's You header); the person icon when nobody is signed in (null). */
export function Initial({ name }: { name: string | null }) {
  return (
    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-[#2E2E35] text-[17px] font-semibold">
      {name === null ? <RemixIcon name="you" className="size-5 text-[#C9C8CE]" /> : name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * A sheet page's header: the title and one quiet line, Close at the end; an optional lead (the avatar) before the title.
 * A page pushed inside the sheet has Back in the lead's place, in one row as the climb sheet's pushed pages have it.
 * A person's page (`person`) sets the name and gym as the You sheet's header does (R7's YouSheet, the shell's
 * mapfirst/YouSheet.tsx: the name as a title, type-title at 20 px, weight 800), so You, its Profile row and another
 * climber read as one header; other pages take the sheet title (type-title).
 */
export function PageHeader({ lead, title, sub, person = false, onBack, onClose, children }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; person?: boolean; onBack?: () => void; onClose: () => void; children?: ReactNode }) {
  const start = onBack ? <SheetHeadButton name="back" icon="arrowLeftS" label="Back" onTap={onBack} /> : lead;
  return (
    <div data-sheet-header>
      <div className={`flex gap-3 px-5 pt-3 pb-1 ${start ? 'items-center' : 'items-start'}`}>
        {start}
        <div className="min-w-0 flex-1">
          <h2 className={person ? 'type-title truncate text-[20px] leading-tight' : 'type-title truncate'}>{title}</h2>
          {sub ? (
            <p className={person ? 'truncate text-[14px]' : 'mt-0.5 truncate text-[15px]'} style={{ color: MUTED }}>
              {sub}
            </p>
          ) : null}
        </div>
        <div className={start ? '' : 'pt-1'}>
          <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
        </div>
      </div>
      {children}
    </div>
  );
}

/** A group's heading, just above its SheetRows (the group keeps its own 20 px top margin). */
export function SectionHead({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="mt-8 -mb-2 flex items-baseline justify-between gap-3 px-5">
      <h3 className="text-[17px] font-semibold">{title}</h3>
      {aside !== undefined && <span className="text-[14px] tabular-nums" style={{ color: MUTED }}>{aside}</span>}
    </div>
  );
}

/** A read-only row in a SheetRows group: a title, an optional second line, and the value at the end. */
export function InfoRow({ title, value, sub, data }: { title: ReactNode; value?: ReactNode; sub?: string; data?: string }) {
  return (
    <div data-row={data} className={`flex w-full items-center gap-3 px-4 text-left ${sub ? 'min-h-[60px] py-2' : 'h-[50px]'}`}>
      {sub ? (
        <span className="min-w-0 flex-1">
          <span className="block text-[16px]">{title}</span>
          <span className="block text-[13px]" style={{ color: MUTED }}>
            {sub}
          </span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-[16px]">{title}</span>
      )}
      {value !== undefined && <span className="shrink-0 text-[16px] font-semibold tabular-nums">{value}</span>}
    </div>
  );
}

/** The grade in a small squircle filled with the hold colour (the climb sheet's title chip, R7 ClimbSheet). */
export function GradeSquircle({ grade, hex }: { grade: string; hex: string | null | undefined }) {
  return (
    <span aria-hidden className="inline-grid h-[26px] min-w-[38px] shrink-0 place-items-center rounded-[9px] px-1.5 text-[14px] font-semibold tabular-nums" style={squircleLook(hex)}>
      {grade}
    </span>
  );
}

/** Three large numbers over their labels (R7's You sheet, in the type scale's 800 numerals). */
export function BigNumbers({ items }: { items: { key: string; value: string; label: string }[] }) {
  return (
    <div data-profile-stats className="mt-5 grid grid-cols-3 gap-2 px-5">
      {items.map((it) => (
        <div key={it.key} data-profile-stat={it.key} className="min-w-0">
          <div className="type-number truncate">{it.value}</div>
          <div className="type-caption mt-1.5" style={{ color: MUTED }}>
            {it.label}
          </div>
        </div>
      ))}
    </div>
  );
}

/** A quiet line: loading, empty and private states. */
export function Quiet({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <p aria-busy={busy || undefined} className="px-5 pt-4 text-[15px] leading-[1.4]" style={{ color: MUTED }}>
      {children}
    </p>
  );
}

/** A failed read: what failed, and a glass Try again. */
export function Retry({ what, onRetry, name }: { what: string; onRetry: () => void; name: string }) {
  return (
    <div role="alert" data-sheet-retry={name} className="flex flex-col items-start gap-3 px-5 pt-4">
      <p className="type-body">{what}</p>
      <GlassTile name={`retry-${name}`} onTap={onRetry} className="type-label flex h-[40px] items-center rounded-full px-5">
        Try again
      </GlassTile>
    </div>
  );
}

/** Signed out, or a profile not finished yet: one sentence and the one filled action, to the sign-in flow. */
export function SignInPrompt({ text, cta }: { text: string; cta: string }) {
  // No router in a bare render (unit tests): the tile is still drawn, it just has nowhere to go.
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined;
  return (
    <div data-profile-signed-out className="flex flex-col gap-4 px-5 pt-4">
      <p className="type-body max-w-[34ch]">{text}</p>
      <GlassTile name="sign-in" fill onTap={() => void router?.navigate({ to: '/onboarding' })} className="flex h-[50px] w-full items-center justify-center rounded-full text-[16px] font-semibold">
        {cta}
      </GlassTile>
    </div>
  );
}
