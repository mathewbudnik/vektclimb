// Whether a piece of UI is inside a glass sheet, and how to close that sheet. GlassSheet (design/sheetKit.tsx) provides
// it; anything rendered in a sheet can read it to drop its own page chrome (back bars, tab bar) and close instead.
import { createContext, useContext } from 'react';

export type SheetCtx = { inSheet: boolean; close: () => void };

export const SheetContext = createContext<SheetCtx>({ inSheet: false, close: () => {} });

export const useSheet = (): SheetCtx => useContext(SheetContext);

/**
 * False while the sheet this is in slides up, true once it has landed (and outside a sheet). Heavy things wait for it
 * (the 3D Climber DNA), so they never freeze the slide.
 */
export const SheetLanded = createContext(true);

export const useSheetLanded = (): boolean => useContext(SheetLanded);
