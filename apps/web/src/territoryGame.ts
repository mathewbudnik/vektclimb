// The territory-game switch (owner, 2026-12-29): the climber app reworked around the territory game is built behind
// it, so the app as it was (tag kaya-replacement-2026-12-29) is the same build with the switch off. Staging builds
// with VITE_TERRITORY=1 (tools/staging/deploy.sh); the live site and the phone apps do not set it.
export const TERRITORY_GAME = import.meta.env.VITE_TERRITORY === '1';
