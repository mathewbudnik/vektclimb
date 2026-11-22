// Zod-free constants the web bundle can import without pulling in the schemas.
export const TIERS = ['BASE', 'CORE', 'PRIME', 'APEX'] as const;
export type TierName = (typeof TIERS)[number];
