import { useEffect, useState, type RefObject } from 'react';

// One observer for the whole list: a card draws its photo once it is within 300 px of the screen.
const callbacks = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | null = null;

function watch(el: Element, near: () => void): () => void {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting) {
          callbacks.get(e.target)?.();
          callbacks.delete(e.target);
          observer?.unobserve(e.target);
        }
    },
    { rootMargin: '300px' },
  );
  callbacks.set(el, near);
  observer.observe(el);
  return () => {
    callbacks.delete(el);
    observer?.unobserve(el);
  };
}

/** True once the element has been within 300 px of the screen (always true where there is no IntersectionObserver). It stays true. */
export function useNear(ref: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    return watch(el, () => setNear(true));
  }, [near, ref]);
  return near;
}
