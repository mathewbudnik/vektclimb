import gsap from 'gsap';

/** True once the load-in has started on this page load: a refetch, a tier switch or a return to MAP never replays it. */
let played = false;
export const loadInPlayed = (): boolean => played;

const WALLS = '[data-layer="base"] [data-walls]';

/** Whether the walls the load-in animates have been drawn yet. */
export const wallsDrawn = (root: ParentNode): boolean => Boolean(root.querySelector(`${WALLS} > [data-wall-id]`));

/**
 * The map's first draw. The floor is already there; the walls rise onto it back to front (y -10 to 0,
 * opacity 0 to 1, 420 ms power3.out, 35 ms apart, the DOM being in depth order), then their halftone ink
 * fades in (300 ms, spread over 350 ms). `onInk` fires as the ink starts, which is when the sheet follows.
 * Reduced motion: no rise and no stagger, one 150 ms fade of the whole drawing. Returns a cleanup that
 * jumps everything to its end state.
 * `quick` (the map-first screen; the mock-up has no load-in, its walls are simply there): the whole gym is up inside
 * half a second, the rise 300 ms with the walls 200 ms apart in all, the ink 250 ms over the next 200; reduced motion shows it at once.
 */
export function playLoadIn(root: ParentNode, reduced: boolean, onInk: () => void, quick = false): () => void {
  const group = root.querySelector<SVGGElement>(WALLS);
  if (!group) {
    onInk();
    return () => {};
  }
  played = true;
  const walls = [...group.querySelectorAll<SVGGElement>(':scope > [data-wall-id], :scope > [data-divider]')];
  const ink = [...group.querySelectorAll<SVGElement>('[data-p]')];
  // The CSS hides the group until this runs; from here it shows, with each wall held at its start.
  group.style.visibility = 'visible';

  const tl = gsap.timeline({
    onComplete: () => {
      group.style.removeProperty('visibility');
    },
  });

  if (reduced && quick) {
    group.style.removeProperty('visibility');
    onInk();
    return () => {};
  }
  if (reduced) {
    // The group's own opacity is React's (dimmed when stale); the fade runs through `--load`, which that opacity multiplies,
    // so a stale toggle during the fade is never overwritten.
    tl.fromTo(group, { '--load': 0 }, { '--load': 1, duration: 0.15, ease: 'none', clearProps: '--load' });
    onInk();
    return () => tl.progress(1);
  }

  // The wall's own opacity is React's and has a CSS transition; the rise fades through `--rise`, which that opacity multiplies.
  const keep = walls.map((w) => w.style.transition);
  walls.forEach((w) => (w.style.transition = 'none'));
  const rise = gsap.fromTo(
    walls,
    { y: -10, '--rise': 0 },
    {
      y: 0,
      '--rise': 1,
      duration: quick ? 0.3 : 0.42,
      ease: 'power3.out',
      stagger: quick ? { amount: 0.2 } : 0.035,
      onComplete: () => {
        gsap.set(walls, { clearProps: 'transform,--rise' });
        walls.forEach((w, i) => {
          w.style.transition = keep[i]!;
          // What GSAP leaves behind from the transform it just cleared.
          w.removeAttribute('data-svg-origin');
          w.style.removeProperty('transform-origin');
        });
      },
    },
  );
  tl.add(rise, 0);
  if (ink.length) {
    gsap.set(ink, { opacity: 0 });
    tl.fromTo(ink, { opacity: 0 }, { opacity: 1, duration: quick ? 0.25 : 0.3, ease: 'power1.out', stagger: { amount: quick ? 0.2 : 0.35 }, clearProps: 'opacity', onStart: onInk }, Math.max(0, rise.duration() - 0.1));
  } else tl.call(onInk, [], Math.max(0, rise.duration() - 0.1));
  return () => {
    tl.progress(1);
    onInk();
  };
}
