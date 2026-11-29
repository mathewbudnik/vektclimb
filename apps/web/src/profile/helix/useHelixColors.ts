import { useDomTheme } from '../../design/useDomTheme';
import { helixColors } from './model';

/** The helix's ink and paper for the theme on `<html>`. */
export function useHelixColors(): { ink: string; paper: string } {
  return helixColors(useDomTheme());
}
