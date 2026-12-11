// Plain words for the spray wall screens: the angle line, link labels and one line per refused or failed write.
export const angleLine = (deg: number): string => `${deg}°`;
export const wallCount = (n: number): string => (n === 0 ? 'No problems yet' : n === 1 ? '1 problem' : `${n} problems`);
/** `Steep · 40° · 12 problems`. A draft wall (staff only) has no problems to count, and a list item without a count reads as before. */
export const wallLinkLabel = (w: { name: string; angleDeg: number; problemCount?: number; status?: string }): string =>
  `${w.name} · ${angleLine(w.angleDeg)}${w.problemCount === undefined || w.status === 'draft' ? '' : ` · ${wallCount(w.problemCount)}`}`;

const codeOf = (e: unknown): string => (typeof e === 'object' && e !== null && typeof (e as { code?: unknown }).code === 'string' ? (e as { code: string }).code : '');

const SIGN_IN = 'Sign in to see this spray wall.';
const signedOut = (e: unknown): boolean => (e as { status?: unknown } | null)?.status === 401 || codeOf(e) === 'profile_incomplete';

/** One line for a photo that was refused here (PhotoError) or by the worker (ApiError). Offline and unknown read as a connection problem. */
export function uploadError(e: unknown): string {
  if (signedOut(e)) return SIGN_IN;
  switch (codeOf(e)) {
    case 'too_large':
      return 'This photo is too big. Try another one.';
    case 'unsupported_type':
    case 'type_mismatch':
    case 'not_image':
      return "This file isn't a photo the app can use. Try a JPEG.";
    case 'metadata':
      return "This photo has camera data the app can't remove. Take or choose it again in the app.";
    case 'bad_size':
    case 'too_small':
      return 'This photo is too small. Use one at least 320 pixels on each side.';
    case 'too_narrow':
      return 'That photo is too narrow. Take one that shows more of the wall.';
    case 'timeout':
      return 'That took too long. Check your connection and try again.';
    case 'unreadable':
      return "This photo couldn't be read on this device. Try another one, or a JPEG.";
    case 'rate_limited':
      return 'This gym has uploaded 10 photos in the last hour. Try again later.';
    case 'suspended':
      return "Your account can't upload right now.";
    case 'not_staff':
      return "Only this gym's staff can add photos.";
    default:
      return "Couldn't upload. Check your connection and try again.";
  }
}

export function wallError(e: unknown): string {
  if (signedOut(e)) return SIGN_IN;
  switch (codeOf(e)) {
    case 'name_taken':
      return 'This gym already has a spray wall with that name.';
    case 'wall_limit':
      return 'This gym already has 2 spray walls. Retire one to add another.';
    case 'name_not_allowed':
      return "That name has words that aren't allowed.";
    case 'invalid':
      return 'Names can be 1 to 40 characters. Angles are whole degrees from 0 to 70.';
    case 'angle_fixed':
      return "The angle can't change once the wall is published.";
    default:
      return "Couldn't save. Check your connection and try again.";
  }
}

export const publishError = (e: unknown): string => (signedOut(e) ? SIGN_IN : codeOf(e) === 'no_photo' ? 'Upload a photo first.' : "Couldn't publish. Check your connection and try again.");
