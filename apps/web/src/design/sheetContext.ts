// Whether a piece of UI is inside a glass sheet, and how to close that sheet. GlassSheet (design/sheetKit.tsx) provides
// it; anything rendered in a sheet can read it to drop its own page chrome (back bars, tab bar) and close instead.
import { createContext, useContext } from 'react';

export type SheetCtx = { inSheet: boolean; close: () => void };

export const SheetContext = createContext<SheetCtx>({ inSheet: false, close: () => {} });

export const useSheet = (): SheetCtx => useContext(SheetContext);
