/** Per-gym game switch: `GAME_OFF_GYMS` is a comma-separated list of gym slugs with the territory game off; `*` turns it off for every gym. */
export function gameOn(env: { GAME_OFF_GYMS?: string }, slug: string): boolean {
  const off = (env.GAME_OFF_GYMS ?? '').split(',').map((s) => s.trim().toLowerCase());
  return !off.includes('*') && !off.includes(slug.toLowerCase());
}
