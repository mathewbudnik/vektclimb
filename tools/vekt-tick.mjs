// The VEKT launch tick (a V that is also a tick and an arrow), in its own 1111 x 1100 drawing space.
// Shared by tools/render-icons.mjs and tools/render-ios-assets.mjs.
export const CENTER = [555.7, 550.2];
/** The two white faces. */
export const FACES = [
  'M186.4 488.5L421.7 976L813.9 327.5L670.1 240.5L438.3 624L337.6 415.5Z',
  'M872.4 68.4L875.1 392.5L584.1 216.6Z',
];
/** The four 3D sides, lightest first: inside of the V, under the arrow head, end of the arrow head, the long side. */
export const SIDES = [
  'M337.6 415.5L438.3 624L488.3 680L387.6 471.5Z',
  'M875.1 392.5L584.1 216.6L634.1 272.6L925.1 448.5Z',
  'M872.4 68.4L875.1 392.5L925.1 448.5L922.4 124.4Z',
  'M813.9 327.5L421.7 976L471.7 1032L863.9 383.5Z',
];
/** The tick as SVG on a 1024 square, centred, at `scale`; `face` and `sides` are fills. */
export const tickSvg = ({ scale = 0.7575, face = '#fff', sides = SIDES.map(() => 'none'), defs = '' } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}<g transform="translate(512 508) scale(${scale}) translate(${-CENTER[0]} ${-CENTER[1]})">` +
  SIDES.map((d, i) => `<path d="${d}" fill="${sides[i]}"/>`).join('') +
  FACES.map((d) => `<path d="${d}" fill="${face}"/>`).join('') +
  '</g></svg>';
