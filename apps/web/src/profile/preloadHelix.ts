let helix: Promise<unknown> | undefined;

/** Starts fetching the three.js Helix chunk (once). Errors are ignored: the real mount retries. */
export function preloadHelix(): void {
  helix ??= import('./helix/HelixCanvas').catch(() => {
    helix = undefined;
  });
}
