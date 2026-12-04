// Game characters (owner, 2026-12-02): computer-run rivals that hold a few wall pieces at modest scores so a
// solo climber can take a wall and lose one. Never hidden: every one is labelled wherever its name shows.
// Switched off per gym (`characters` in gyms.config_json). Names are placeholders for the owner to review.
import type { GymSlug } from './gyms';
import type { InkId } from './inks';
import type { TierName as Tier } from './tiers';

export type GameCharacter = {
  id: string;
  name: string;
  tier: Tier;
  /** The named wall (wallNames.ts) the character prefers to hold pieces of. */
  home: string;
  ink: InkId;
};

const sst = (n: string, tier: Tier, name: string, home: string, ink: InkId, i: number): GameCharacter => ({
  id: `char-sst-${n}-${i}`,
  name,
  tier,
  home,
  ink,
});

export const GAME_CHARACTERS: Partial<Record<GymSlug, GameCharacter[]>> = {
  sst: [
    sst('base', 'BASE', 'Pebble', 'Pearl', 'teal', 1),
    sst('base', 'BASE', 'Moth', 'Wave Wall', 'pink', 2),
    sst('base', 'BASE', 'Juniper', 'Arch', 'green', 3),
    sst('core', 'CORE', 'Vesper', 'Comp Wall', 'sunflower', 1),
    sst('core', 'CORE', 'Flint', 'Hummingbird', 'orange', 2),
    sst('core', 'CORE', 'Marlow', 'Geo', 'aqua', 3),
    sst('prime', 'PRIME', 'Onyx', 'Arch', 'burgundy', 1),
    sst('prime', 'PRIME', 'Sable', 'Comp Wall', 'blue', 2),
    sst('prime', 'PRIME', 'Rook', 'Hummingbird', 'teal', 3),
    sst('apex', 'APEX', 'Zenith', 'Comp Wall', 'pink', 1),
    sst('apex', 'APEX', 'Wraith', 'Geo', 'sunflower', 2),
    sst('apex', 'APEX', 'Atlas', 'Arch', 'green', 3),
  ],
};

export const CHARACTER_LABEL = 'Game character';

export const isCharacterId = (id: string): boolean => id.startsWith('char-');
