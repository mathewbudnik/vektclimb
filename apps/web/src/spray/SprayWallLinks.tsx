// The gym sheet's spray wall row: a text button per wall the viewer can see, and Add a spray wall for staff.
// Shows nothing while loading, on an error, or when there is nothing to show. Game-free.
import type { SprayWall } from '@vekt/shared';
import { useState } from 'react';
import { wallLinkLabel } from './copy';
import { AddSprayWallSheet } from './AddSprayWallSheet';
import { useSprayList } from './useSpray';
import { sprayTextButton } from './glass';

const ACTION = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';

export function SprayWallLinks({ slug, gymName, onOpen }: { slug: string; gymName: string; onOpen: (wallId: string) => void }) {
  const q = useSprayList(slug);
  const [adding, setAdding] = useState(false);
  if (q.isPending || q.isError || !q.data) return null;
  const { walls, canAdd, canEdit } = q.data;
  if (walls.length === 0 && !canAdd) return null;
  return (
    <div role="group" aria-label={`Spray walls at ${gymName}`} data-spray-walls className="flex flex-wrap items-center gap-x-1">
      <span className="text-[13px] text-fg-muted">Spray walls</span>
      {walls.map((w) => (
        <button key={w.id} type="button" data-spray-wall={w.id} onClick={() => onOpen(w.id)} className={sprayTextButton(`${ACTION} min-h-11`)}>
          {wallLinkLabel(w)}
          {canEdit && w.status === 'draft' && <span className="font-normal text-fg-muted">&nbsp;· Draft</span>}
        </button>
      ))}
      {canAdd && (
        <button type="button" data-add-spray-wall aria-haspopup="dialog" onClick={() => setAdding(true)} className={sprayTextButton(ACTION)}>
          Add a spray wall
        </button>
      )}
      {adding && (
        <AddSprayWallSheet
          slug={slug}
          onClose={() => setAdding(false)}
          onDone={(wall: SprayWall) => {
            setAdding(false);
            onOpen(wall.id);
          }}
        />
      )}
    </div>
  );
}
