// The gym page's Spray walls section: one row per wall the viewer can see, or a plain line when the gym has none.
// Staff also get Add a spray wall. Reads the spray list; the spray screens themselves live in ../spray.
import type { SprayWall } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { Icon } from '../design/icons';
import { AddSprayWallSheet } from '../spray/AddSprayWallSheet';
import { wallLinkLabel } from '../spray/copy';
import { useSprayList } from '../spray/useSpray';
import { FOCUS, MUTED, TEXT_BUTTON } from '../lists/styles';

export const sprayEmptyLine = (gymName: string) => `No spray walls at ${gymName} yet.`;

export function SpraySection({ slug, gymName, go }: { slug: string; gymName: string; go: (href: string) => void }) {
  const q = useSprayList(slug);
  const [adding, setAdding] = useState(false);
  let body: ReactNode;
  if (q.isPending) body = <p className={`${MUTED} py-3`} aria-busy="true">Loading spray walls</p>;
  else if (q.isError || !q.data)
    body = (
      <div className="flex flex-col items-start py-2">
        <p className="text-[15px]">Couldn't load the spray walls.</p>
        <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
      </div>
    );
  else {
    const { walls, canAdd, canEdit } = q.data;
    body = (
      <>
        {walls.length === 0 ? (
          <p data-spray-empty className="py-3 text-[15px] leading-[1.4]">{sprayEmptyLine(gymName)}</p>
        ) : (
          <ul className="pt-1">
            {walls.map((w) => (
              <li key={w.id} className="border-t border-hair">
                <a
                  href={`/spray/${encodeURIComponent(w.id)}`}
                  data-spray-wall={w.id}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    go(`/spray/${encodeURIComponent(w.id)}`);
                  }}
                  className={`vekt-press flex min-h-14 items-center gap-3 py-2.5 ${FOCUS}`}
                >
                  <span className="flex-1 truncate text-[15px]">
                    {wallLinkLabel(w)}
                    {canEdit && w.status === 'draft' && <span className="text-fg-muted"> · Draft</span>}
                  </span>
                  <Icon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
                </a>
              </li>
            ))}
          </ul>
        )}
        {canAdd && (
          <button type="button" data-add-spray-wall aria-haspopup="dialog" onClick={() => setAdding(true)} className={`${TEXT_BUTTON} -ml-2 self-start`}>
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
