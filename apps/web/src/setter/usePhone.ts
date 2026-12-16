import { useEffect, useState } from 'react';

// The setter side's phone build (owner, 2026-12-16): below Tailwind's `lg` (64rem) a screen shows what a setter needs on
// the floor; from `lg` up it keeps the full Plastic-style detail. Without matchMedia (server render, unit tests) it reads
// as desktop, so nothing is left out there.
const PHONE = '(max-width: 63.99rem)';
const isPhone = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE).matches;

/** True below `lg`, read on first render and kept live. */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(isPhone);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(PHONE);
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}
