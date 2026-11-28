import type { VektGlyphName, VektSurface } from './icons';

/** Scarcity tiers matching progression provenance and visual finish. */
export type RarityTier = 'starter' | 'specialist' | 'champion' | 'seasonal';

export type RarityMeta = {
  id: RarityTier;
  label: string;
  chipBg: string;
  chipFg: string;
  sheen: boolean;
};

export const RARITY_META: Record<RarityTier, RarityMeta> = {
  starter: {
    id: 'starter',
    label: 'Default',
    chipBg: 'color-mix(in oklch, var(--fg) 10%, transparent)',
    chipFg: 'currentColor',
    sheen: false,
  },
  specialist: {
    id: 'specialist',
    label: 'Special',
    chipBg: '#C3A8FF',
    chipFg: '#171326',
    sheen: false,
  },
  champion: {
    id: 'champion',
    label: 'Champion',
    chipBg: '#E5D849',
    chipFg: '#171326',
    sheen: true,
  },
  seasonal: {
    id: 'seasonal',
    label: 'Seasonal',
    chipBg: '#6F00FF',
    chipFg: '#FFFFFF',
    sheen: true,
  },
};

export type EmblemDef = {
  id: VektGlyphName;
  label: string;
  rarity: RarityTier;
  unlockedByDefault: boolean;
  /** Future custom artist asset URL; falls back to Direction-A VektGlyph SVG. */
  artworkUrl?: string;
};

export type BannerId =
  | 'infra-red'
  | 'supernova'
  | 'arctic-mint'
  | 'acid-haus'
  | 'sakura-dusk'
  | 'desert-clay'
  | 'cobalt-surf'
  | 'obsidian-gold'
  | 'chrome-acid'
  | 'matcha-cream';

export type BannerDef = {
  id: BannerId;
  label: string;
  rarity: RarityTier;
  bgHex: string;
  fgHex: string;
  borderHex: string;
  recommendedSurface: VektSurface;
  unlockedByDefault: boolean;
  /** Future custom artist artwork plate URL; procedural SVG artwork renders until supplied. */
  artworkUrl?: string;
};

export type TitleDef = {
  id: string;
  label: string;
  rarity: RarityTier;
  unlockedByDefault: boolean;
};

export type TrimId = 'auto' | VektSurface;

export type TrimDef = {
  id: TrimId;
  label: string;
  bgHex?: string;
  fgHex?: string;
  borderHex?: string;
  swatchHex: string;
};

export type StarterLoadout = {
  emblemId: VektGlyphName;
  bannerId: BannerId;
  titleId: string;
  trimId: TrimId;
};

/** Default starter pins with distinct silhouette personality (4x3 grid). */
export const STARTER_EMBLEMS: readonly EmblemDef[] = [
  { id: 'oni', label: 'Oni', rarity: 'champion', unlockedByDefault: true },
  { id: 'bomb', label: 'Bomb', rarity: 'starter', unlockedByDefault: true },
  { id: 'skull', label: 'Skull', rarity: 'starter', unlockedByDefault: true },
  { id: 'fox', label: 'Kitsune', rarity: 'specialist', unlockedByDefault: true },
  { id: 'shaka', label: 'Shaka', rarity: 'starter', unlockedByDefault: true },
  { id: 'dice', label: 'Dice', rarity: 'starter', unlockedByDefault: true },
  { id: 'rocket', label: 'Rocket', rarity: 'starter', unlockedByDefault: true },
  { id: 'heart', label: 'Split', rarity: 'specialist', unlockedByDefault: true },
  { id: 'ghost', label: 'Phantom', rarity: 'starter', unlockedByDefault: true },
  { id: 'flash', label: 'Bolt', rarity: 'starter', unlockedByDefault: true },
  { id: 'lead', label: 'Crown', rarity: 'champion', unlockedByDefault: true },
  { id: 'contested', label: 'Duel', rarity: 'specialist', unlockedByDefault: true },
];

/** 10 distinct multi-palette graphic banners giving climbers genuine color & mood variety. */
export const STARTER_BANNERS: readonly BannerDef[] = [
  {
    id: 'infra-red',
    label: 'Thermal',
    rarity: 'champion',
    bgHex: '#1B0047',
    fgHex: '#FFFFFF',
    borderHex: '#6F00FF',
    recommendedSurface: 'aubergine',
    unlockedByDefault: true,
  },
  {
    id: 'supernova',
    label: 'Solar Flare',
    rarity: 'specialist',
    bgHex: '#181115',
    fgHex: '#FFF6EB',
    borderHex: '#FF5A1F',
    recommendedSurface: 'aubergine',
    unlockedByDefault: true,
  },
  {
    id: 'arctic-mint',
    label: 'Glacier Mint',
    rarity: 'starter',
    bgHex: '#072C37',
    fgHex: '#EBFFFD',
    borderHex: '#2CE3CB',
    recommendedSurface: 'aubergine',
    unlockedByDefault: true,
  },
  {
    id: 'acid-haus',
    label: 'Acid Checker',
    rarity: 'specialist',
    bgHex: '#121215',
    fgHex: '#F7FFE0',
    borderHex: '#C8FF00',
    recommendedSurface: 'aubergine',
    unlockedByDefault: true,
  },
  {
    id: 'sakura-dusk',
    label: 'Midnight Blossom',
    rarity: 'specialist',
    bgHex: '#190E27',
    fgHex: '#FFF0F6',
    borderHex: '#FF6B9D',
    recommendedSurface: 'aubergine',
    unlockedByDefault: true,
  },
  {
    id: 'desert-clay',
    label: 'Terracotta Heat',
    rarity: 'starter',
    bgHex: '#7A2717',
    fgHex: '#FFF4E6',
    borderHex: '#E88D48',
    recommendedSurface: 'coral',
    unlockedByDefault: true,
  },
  {
    id: 'cobalt-surf',
    label: 'Rip Tide',
    rarity: 'starter',
    bgHex: '#081B4B',
    fgHex: '#EEF7FF',
    borderHex: '#2979FF',
    recommendedSurface: 'indigo',
    unlockedByDefault: true,
  },
  {
    id: 'obsidian-gold',
    label: 'Black Gold',
    rarity: 'champion',
    bgHex: '#0E0E10',
    fgHex: '#FFF3CC',
    borderHex: '#E5C158',
    recommendedSurface: 'aubergine',
    unlockedByDefault: true,
  },
  {
    id: 'chrome-acid',
    label: 'Chrome Wave',
    rarity: 'specialist',
    bgHex: '#202733',
    fgHex: '#F4F7FA',
    borderHex: '#9EB2C9',
    recommendedSurface: 'aubergine',
    unlockedByDefault: true,
  },
  {
    id: 'matcha-cream',
    label: 'Matcha Velvet',
    rarity: 'starter',
    bgHex: '#1C3B2B',
    fgHex: '#F7F2E2',
    borderHex: '#9DE065',
    recommendedSurface: 'aubergine',
    unlockedByDefault: true,
  },
];

/** Weird, memorable & funny titles in the spirit of Mr. Sloper Daddy & Slab Queen. */
export const STARTER_TITLES: readonly TitleDef[] = [
  { id: 'sloper-daddy', label: 'Mr. Sloper Daddy', rarity: 'champion', unlockedByDefault: true },
  { id: 'slab-queen', label: 'Slab Queen', rarity: 'starter', unlockedByDefault: true },
  { id: 'beta-sprayer', label: 'Beta Sprayer', rarity: 'starter', unlockedByDefault: true },
  { id: 'chalk-sniffer', label: 'Chalk Connoisseur', rarity: 'starter', unlockedByDefault: true },
  { id: 'rental-shoe', label: 'Built Like a Rental Shoe', rarity: 'specialist', unlockedByDefault: true },
  { id: 'shirt-off-v3', label: 'Shirt Off For V3', rarity: 'champion', unlockedByDefault: true },
  { id: 'unwashed-beanie', label: 'Unwashed Beanie', rarity: 'starter', unlockedByDefault: true },
  { id: 'scream-for-no-reason', label: 'Power Screaming on V1', rarity: 'specialist', unlockedByDefault: true },
  { id: 'tax-evasion', label: 'Dyno Tax Evader', rarity: 'champion', unlockedByDefault: true },
  { id: 'ceo-of-falling', label: 'CEO of Falling', rarity: 'starter', unlockedByDefault: true },
  { id: 'built-worse', label: 'Built Different (Worse)', rarity: 'starter', unlockedByDefault: true },
  { id: 'gravity-opps', label: 'Gravity Has Me Listed', rarity: 'starter', unlockedByDefault: true },
  { id: 'crimps-prayers', label: 'Crimps & Prayers', rarity: 'starter', unlockedByDefault: true },
  { id: 'lord-of-jugs', label: 'Lord of the Jugs', rarity: 'starter', unlockedByDefault: true },
  { id: 'allegedly-sending', label: 'Allegedly Sending', rarity: 'starter', unlockedByDefault: true },
  { id: 'emotional-spotter', label: 'Emotional Support Spotter', rarity: 'specialist', unlockedByDefault: true },
];

export const CARD_TRIMS: readonly TrimDef[] = [
  {
    id: 'auto',
    label: 'Banner Native',
    swatchHex: 'conic-gradient(#FF5A1F, #2CE3CB, #C8FF00, #FF6B9D, #E5C158)',
  },
  {
    id: 'paper',
    label: 'Limestone',
    bgHex: '#F4F3EE',
    fgHex: '#171326',
    borderHex: '#C9C4B8',
    swatchHex: '#F4F3EE',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    bgHex: '#6F00FF',
    fgHex: '#FFFFFF',
    borderHex: '#3C008F',
    swatchHex: '#6F00FF',
  },
  {
    id: 'aubergine',
    label: 'Aubergine',
    bgHex: '#171326',
    fgHex: '#F4F3EE',
    borderHex: '#6F00FF',
    swatchHex: '#171326',
  },
  {
    id: 'coral',
    label: 'Coral',
    bgHex: '#F15060',
    fgHex: '#FFFFFF',
    borderHex: '#9C2332',
    swatchHex: '#F15060',
  },
];

export const DEFAULT_LOADOUT: StarterLoadout = {
  emblemId: 'oni',
  bannerId: 'infra-red',
  titleId: 'sloper-daddy',
  trimId: 'auto',
};

/** Generic fallback picker for non-empty starter tables under strict noUncheckedIndexedAccess. */
function findOrFirst<T extends { id: string }>(items: readonly T[], id: string): T {
  return items.find((item) => item.id === id) ?? (items[0] as T);
}

export const findEmblem = (id: string): EmblemDef => findOrFirst(STARTER_EMBLEMS, id);

export const findBanner = (id: string): BannerDef => findOrFirst(STARTER_BANNERS, id);

export const findTitle = (id: string): TitleDef => findOrFirst(STARTER_TITLES, id);

export const findTrim = (id: string): TrimDef => findOrFirst(CARD_TRIMS, id);
