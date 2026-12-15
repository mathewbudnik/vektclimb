// Features the owner parked on 2026-12-14: their code, tables and tests stay, their entry points leave the screens.
// One list that the web and the worker both read, so un-parking one is a one-line change here.
export const PARKED = ['crews', 'divisions', 'trophies', 'faNaming'] as const;

export type ParkedFeature = (typeof PARKED)[number];

/** True while the feature is parked. `unparked` switches single features back on (tests, e2e). */
export function isParked(feature: ParkedFeature, unparked: readonly string[] = []): boolean {
  return (PARKED as readonly string[]).includes(feature) && !unparked.includes(feature);
}
