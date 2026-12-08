// How a style tag reads on a chip. Kept apart from the API code so any screen can use it.

/** "holds-crimp" is shown "crimp"; "movement-drop-knee" "drop knee". */
export const tagLabel = (tag: string): string => tag.split('-').slice(1).join(' ');
