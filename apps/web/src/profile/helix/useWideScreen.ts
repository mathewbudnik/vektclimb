// Picks the helix renderer: three.js only at the lg breakpoint (1024 px) and up.
// Read synchronously on the first render so a phone never starts the 3D import.
import { useEffect, useState } from 'react';

const WIDE = '(min-width: 1024px)';

export const matchesWide = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE).matches;

export function useWideScreen(): boolean {
  const [wide, setWide] = useState(matchesWide);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(WIDE);
    const onChange = () => setWide(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return wide;
}
