// How a style tag reads on a chip. Kept apart from the API code so any screen can use it.

/** "holds-crimp" is shown "crimp"; "movement-drop-knee" "drop knee". */
export const tagLabel = (tag: string): string => tag.split('-').slice(1).join(' ');

/** A warning's text with any raw tag id ("holds-crimp") written the way its chip reads ("crimp"). The shared checks put the id in. */
export const readable = (text: string): string => text.replace(/\b(?:terrain|holds|movement)-[a-z]+(?:-[a-z]+)*/g, tagLabel);
