// The gym page's Spray walls section: one row per wall (photo, name, climbs), then your climbs, the leaderboard and lists.
// Staff also get Add a spray wall. Reads the spray list; the spray screens themselves live in ../spray.
import type { SprayWall, SprayWallListItem } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { AddSprayWallSheet } from '../spray/AddSprayWallSheet';
import { GYM_SHOWS, gymSprayHref, showTitle } from '../spray/gymPages';
import { usePhotoUrl } from '../spray/usePhotoUrl';
import { useSprayList } from '../spray/useSpray';
import { FOCUS, MUTED, TEXT_BUTTON } from '../lists/styles';
import { climbsLine } from './copy';
import { sprayTextButton } from '../spray/glass';

export const sprayEmptyLine = (gymName: string) => `No spray walls at ${gymName} yet.`;

function Link({ href, go, className, children, ...rest }: { href: string; go: (href: string) => void; className: string; children: ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
      className={`vekt-press ${className} ${FOCUS}`}
      {...rest}
    >
      {children}
    </a>
  );
}

const Chevron = () => <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-fg-muted" />;

/** Rows run edge to edge: the section around them is padded. */
const ROW = '-mx-4 flex items-center gap-3 border-t border-hair px-4';

function WallRow({ wall, staff, go }: { wall: SprayWallListItem; staff: boolean; go: (href: string) => void }) {
  const { url } = usePhotoUrl(wall.photo?.id ?? null);
  const draft = staff && wall.status === 'draft';
  return (
    <li>
      <Link href={`/spray/${encodeURIComponent(wall.id)}`} go={go} data-spray-wall={wall.id} className={`${ROW} min-h-[66px] py-2.5 leading-tight`}>
        {url ? <img src={url} alt="" className="size-11 shrink-0 rounded-lg object-cover" /> : <span aria-hidden="true" className="size-11 shrink-0 rounded-lg bg-tile" />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[16px] font-semibold">{wall.name}</span>
          <span className={MUTED}>{draft ? 'Draft' : climbsLine(wall.problemCount)}</span>
        </span>
        <Chevron />
      </Link>
    </li>
  );
}

export function SpraySection({ slug, gymName, go }: { slug: string; gymName: string; go: (href: string) => void }) {
  const q = useSprayList(slug);
  const [adding, setAdding] = useState(false);
  let body: ReactNode;
  if (q.isPending) body = <p className={`${MUTED} py-3`} aria-busy="true">Loading spray walls</p>;
  else if (q.isError || !q.data)
    body = (
      <div className="flex flex-col items-start py-2">
        <p className="text-[15px]">Couldn't load the spray walls.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </div>
    );
  else {
    const { walls, canAdd, canEdit } = q.data;
    body = (
      <>
        {walls.length === 0 ? (
          <p data-spray-empty className="py-3 text-[15px] leading-[1.4]">{sprayEmptyLine(gymName)}</p>
        ) : (
          <ul className="pt-2">
            {walls.map((w) => <WallRow key={w.id} wall={w} staff={canEdit} go={go} />)}
          </ul>
        )}
        {walls.some((w) => w.status === 'published') && (
          <nav aria-label="Spray walls">
            <div className={`${ROW} justify-between`}>
              {GYM_SHOWS.map((show) => (
                <Link key={show} href={gymSprayHref(slug, show)} go={go} className="inline-flex min-h-11 items-center text-[15px] font-semibold">
                  {showTitle[show]}
                </Link>
              ))}
            </div>
            {(['leaderboard', 'lists'] as const).map((page) => (
              <Link key={page} href={gymSprayHref(slug, page)} go={go} className={`${ROW} min-h-14 justify-between text-[15px]`}>
                {page === 'lists' ? 'Lists' : 'Leaderboard'}
                <Chevron />
              </Link>
            ))}
          </nav>
        )}
        {canAdd && (
          <button type="button" data-add-spray-wall aria-haspopup="dialog" onClick={() => setAdding(true)} className={sprayTextButton(`${TEXT_BUTTON} -ml-2 self-start`)}>
            Add a spray wall
          </button>
        )}
        {adding && (
          <AddSprayWallSheet
            slug={slug}
            onClose={() => setAdding(false)}
            onDone={(wall: SprayWall) => {
              setAdding(false);
              go(`/spray/${encodeURIComponent(wall.id)}`);
            }}
          />
        )}
      </>
    );
  }
  return body;
}
