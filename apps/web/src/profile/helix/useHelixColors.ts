import { useMemo } from 'react';
import { useDomTheme } from '../../design/useDomTheme';
import { helixColors, pillarHex, type PillarId } from './model';

/** The helix's ink, paper and strand colours for the theme on `<html>`. */
export function useHelixColors(): { ink: string; paper: string; pillars: Record<PillarId, string> } {
  const theme = useDomTheme();
  return useMemo(() => ({ ...helixColors(theme), pillars: pillarHex(theme) }), [theme]);
}
