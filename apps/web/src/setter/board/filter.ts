// The board's filters (round 3, track B): by setter and by colour. Chips that don't match are dimmed, on boulder walls
// and on the rope anchor board alike, since both draw SlotChip and it reads the filter from here.
import { createContext, useContext } from 'react';
import type { SetterClimb } from '@vekt/shared';

export type BoardFilter = { setter: string | null; color: string | null };
export const NO_FILTER: BoardFilter = { setter: null, color: null };

export const BoardFilterContext = createContext<BoardFilter>(NO_FILTER);
export const useBoardFilter = () => useContext(BoardFilterContext);

export const isFiltering = (f: BoardFilter) => f.setter !== null || f.color !== null;

/** A climb the filter keeps: held by that setter ("open" for the pool) and painted that colour. */
export const keeps = (f: BoardFilter, c: Pick<SetterClimb, 'claimedBy' | 'colorId'>): boolean =>
  (f.setter === null || (f.setter === 'open' ? c.claimedBy === null : c.claimedBy === f.setter)) && (f.color === null || c.colorId === f.color);
