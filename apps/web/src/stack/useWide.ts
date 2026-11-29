import { useEffect, useState } from 'react';

// Tailwind's `lg`: from here up the stack sits beside the board; below it, phones open it as a sheet.
const WIDE = '(min-width: 64rem)';
const isWide = () => typeof window !== 'undefined' && window.matchMedia(WIDE).matches;

/** True at Tailwind's `lg` (64rem) and wider, read synchronously on first render and kept live. */
export function useWide(): boolean {
  const [wide, setWide] = useState(isWide);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}
