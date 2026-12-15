// The ⋯ of the spray screens: the app bar button and the rows inside its sheet. A row is a link (`href`) or a button.
import type { ReactNode, Ref } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { SHEET_ROW } from '../safety/ReportSheet';
import { FOCUS_RING } from './chipStyle';
import { GlassIconButton, useSprayGlass } from './glass';
import { ListLink } from './ListLink';

export type MenuRow = { key: string; label: string; note?: string; href?: string; onSelect?: () => void; pressed?: boolean; disabled?: boolean };

export function MoreButton({ onClick, ref }: { onClick: () => void; ref?: Ref<HTMLButtonElement> }) {
  const glass = useSprayGlass();
  if (glass) return <GlassIconButton ref={ref} icon="dotsThree" label="More" haspopup="dialog" onClick={onClick} data-more="" />;
  return (
    <button ref={ref} type="button" data-more aria-label="More" aria-haspopup="dialog" onClick={onClick} className={`vekt-press grid size-11 place-items-center ${FOCUS_RING}`}>
      <RemixIcon name="dotsThree" className="size-6" />
    </button>
  );
}

function Body({ row }: { row: MenuRow }): ReactNode {
  return (
    <span className="flex min-w-0 flex-col py-2">
      <span>{row.label}</span>
      {row.note && <span className="text-[13px] font-normal text-fg-muted">{row.note}</span>}
    </span>
  );
}

export function MenuRows({ rows, go }: { rows: MenuRow[]; go: (href: string) => void }) {
  return (
    <ul className="flex flex-col">
      {rows.map((r) => (
        <li key={r.key}>
          {r.href ? (
            <ListLink href={r.href} go={go} className={`${SHEET_ROW} ${FOCUS_RING}`} data-menu-row={r.key}>
              <Body row={r} />
            </ListLink>
          ) : (
            <button type="button" data-menu-row={r.key} aria-pressed={r.pressed} aria-disabled={r.disabled || undefined} onClick={r.onSelect} className={`${SHEET_ROW} ${FOCUS_RING} aria-disabled:text-fg-muted`}>
              <Body row={r} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
