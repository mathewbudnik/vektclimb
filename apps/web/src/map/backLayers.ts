// Back steps out of the map's layers one at a time (owner 2026-12-11: "pressing back clears it"): a focused climb
// first, then the wall's sheet, then the page. Each layer that opens adds a history entry at the same address; the
// phone's Back (or the browser's) pops it and the layer closes. A layer closed by hand (×, a tap off, Escape) takes
// its own entry back off, so Back never lands on a layer that is already gone.
import { useRouter, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';

const INDEX = '__TSR_index';
const indexOf = (state: unknown): number => Number((state as Record<string, unknown> | undefined)?.[INDEX] ?? 0);

/** `level`: how many layers are open now. `onPop(n)`: Back closed the top `n` of them. */
export function useBackLayers(level: number, onPop: (n: number) => void) {
  const router = useRouter();
  /** The history index of each layer's entry, bottom first. */
  const stack = useRef<number[]>([]);
  const pop = useRef(onPop);
  pop.current = onPop;
  const at = useRouterState({ select: (s) => indexOf(s.location.state) });

  // Back (or anything else that went below a layer's entry) closes that layer.
  useEffect(() => {
    let n = 0;
    while (stack.current.length > 0 && at < stack.current[stack.current.length - 1]!) {
      stack.current.pop();
      n++;
    }
    if (n > 0) pop.current(n);
  }, [at]);

  useEffect(() => {
    const h = router.history;
    while (stack.current.length < level) {
      h.push(h.location.href, { ...(h.location.state as object), vektLayer: stack.current.length + 1 } as never);
      // The router batches pushes made in one tick into one browser entry: write each one out now, so every layer
      // gets its own Back.
      h.flush();
      stack.current.push(indexOf(h.location.state));
    }
    if (stack.current.length > level) {
      const extra = stack.current.length - level;
      const top = stack.current[stack.current.length - 1]!;
      stack.current.length = level;
      // Only step back over entries that are still ours and still on top.
      if (indexOf(h.location.state) === top) h.go(-extra);
    }
  }, [level, router]);
}
