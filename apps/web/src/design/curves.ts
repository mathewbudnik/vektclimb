// The springs as plain curves, for motion elements that move on their own (a page in a sheet, a petal, a tick).
// `type: 'spring'` on a motion element reaches the browser as a CSS linear() curve, and an iPhone before iOS 27.3 plays
// those on the page's own thread: 60 a second at best, and stopped whenever the page is busy (owner 2026-12-19: "not choppy
// whatsoever"). A plain curve on a transform or an opacity is played by the compositor on every version. Anything a finger
// can turn round mid-flight still uses springTo and usePaint (design/interruptible.ts).

/** The house spring (350/34, design/spring.ts), within 1 % of it all the way. */
export const HOUSE_CURVE = { type: 'tween', duration: 0.34, ease: [0.228, 0.15, 0.192, 1.051] } as const;

/** Goes past its size and settles. Only the send gauge's level number and level-up tag, and Welcome's button letting go (2026-12-22). */
export const POP_CURVE = { type: 'tween', duration: 0.3, ease: [0.34, 1.56, 0.64, 1] } as const;
