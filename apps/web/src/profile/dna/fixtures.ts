// The made-up climber from the Blender renders (helix-blender/data.py), as a Dna: the dev preview and e2e use it.
import type { Dna, StyleId } from '@vekt/shared';

// name, solid grade (3 sends), best grade; -1 = none yet (data.py).
const ST: [StyleId, number, number][] = [
  ['terrain-overhang', 5, 6], ['terrain-roof', 3, 4], ['terrain-arete', 4, 5], ['terrain-vert', 4, 4], ['terrain-slab', 2, 3], ['terrain-dihedral', 2, 2],
  ['holds-crimp', 4, 5], ['holds-pinch', 3, 4], ['holds-jug', 4, 4], ['holds-sloper', 1, 2], ['holds-sidepull', 2, 3], ['holds-pocket', -1, -1],
  ['movement-heel-hook', 4, 5], ['movement-toe-hook', 3, 3], ['movement-drop-knee', 3, 4], ['movement-compression', 1, 2], ['movement-mantle', 2, 2], ['movement-dyno', -1, 0],
];

const LINKS: [StyleId, StyleId, number][] = [
  ['terrain-overhang', 'movement-heel-hook', 5], ['terrain-overhang', 'holds-crimp', 4], ['terrain-arete', 'movement-drop-knee', 4],
  ['terrain-vert', 'holds-crimp', 4], ['terrain-roof', 'movement-toe-hook', 3], ['holds-jug', 'movement-heel-hook', 3],
  ['holds-pinch', 'movement-compression', 2], ['terrain-slab', 'holds-sloper', 2], ['terrain-dihedral', 'movement-mantle', 1],
  ['terrain-vert', 'holds-sidepull', 1],
];

export const MADE_UP_DNA: Dna = {
  state: 'named',
  cap: 6,
  taggedSends: 41,
  style: 'Overhang crimper',
  top: ['terrain-overhang', 'holds-crimp', 'movement-heel-hook'],
  skills: ST.map(([id, solid, best]) => ({
    id,
    strand: id.split('-')[0] as Dna['skills'][number]['strand'],
    level: solid < 0 ? null : solid,
    tip: best < 0 ? null : best,
    sends: best < 0 ? 0 : solid < 0 ? 1 : 4,
    next: best < 0 ? null : { count: solid < 0 ? 1 : 2, of: 3, grade: solid < 0 ? best : solid + 1 },
  })),
  links: LINKS.map(([a, b, grade]) => ({ a, b, grade })),
  halves: [],
};
