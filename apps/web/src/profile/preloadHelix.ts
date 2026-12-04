import { matchesWide } from './helix/useWideScreen';

let helix: Promise<unknown> | undefined;

/**
 * Starts fetching the three.js Helix chunk (once). Errors are ignored: the real mount retries.
 * Only on wide screens: phones draw the flat helix, and running this chunk on a phone was a 65 ms
 * long task on the tap that opens You, for a renderer that is only used after tapping 3D.
 */
export function preloadHelix(): void {
  if (!matchesWide()) return;
  helix ??= import('./helix/HelixCanvas').catch(() => {
    helix = undefined;
  });
}
