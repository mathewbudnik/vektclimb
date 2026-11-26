// The 30 mastery-helix style ids (10 rungs × terrain, holds, movement), in rung order.
// The worker validates scout votes against this; the web helix's RUNG_SPECS uses the same ids.
export const STYLE_IDS = [
  'terrain-slab', 'holds-jug', 'movement-smearing',
  'terrain-vert', 'holds-sidepull', 'movement-flagging',
  'terrain-dihedral', 'holds-undercling', 'movement-mantle',
  'terrain-arete', 'holds-crimp', 'movement-drop-knee',
  'terrain-traverse', 'holds-pinch', 'movement-heel-hook',
  'terrain-overhang', 'holds-sloper', 'movement-toe-hook',
  'terrain-prow', 'holds-volume', 'movement-compression',
  'terrain-lip', 'holds-pocket', 'movement-deadpoint',
  'terrain-cave', 'holds-gaston', 'movement-dyno',
  'terrain-roof', 'holds-dual-tex', 'movement-coordination',
] as const;

export type StyleId = (typeof STYLE_IDS)[number];
