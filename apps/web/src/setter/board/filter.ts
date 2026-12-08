// The board's filters (round 3, track B): by setter, by colour, and not done yet (Plastic's "Hide Completed"). Chips that don't match are dimmed, on boulder walls
// and on the rope anchor board alike, since both draw SlotChip and it reads the filter from here.
import { createContext, useContext } from 'react';
import { SETTER_STATUS, type SetterClimb } from '@vekt/shared';

export type BoardFilter = { setter: string | null; color: string | null; unfinished: boolean };
export const NO_FILTER: BoardFilter = { setter: null, color: null, unfinished: false };

export const BoardFilterContext = createContext<BoardFilter>(NO_FILTER);
export const useBoardFilter = () => useContext(BoardFilterContext);

export const isFiltering = (f: BoardFilter) => f.setter !== null || f.color !== null || f.unfinished;

/** A climb the filter keeps: held by that setter ("open" for the pool), painted that colour, and short of Complete when asked. */
export const keeps = (f: BoardFilter, c: Pick<SetterClimb, 'claimedBy' | 'colorId' | 'status'>): boolean =>
  (f.setter === null || (f.setter === 'open' ? c.claimedBy === null : c.claimedBy === f.setter)) &&
  (f.color === null || c.colorId === f.color) &&
  (!f.unfinished || c.status < SETTER_STATUS.COMPLETE);
