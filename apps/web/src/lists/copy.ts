// Plain words for the lists screens: error lines, counts, and the share link.
const FALLBACK = "Couldn't save. Check your connection and try again.";

type Coded = { status: number; code: string };
const coded = (e: unknown): e is Coded => typeof e === 'object' && e !== null && typeof (e as Coded).status === 'number' && typeof (e as Coded).code === 'string';

/** One line for a refused or failed list write. Offline and anything unknown read as a connection problem. */
export function errorLine(e: unknown): string {
  if (!coded(e)) return FALLBACK;
  if (e.status === 403 && e.code === 'suspended') return "Your account can't name lists right now.";
  switch (e.code) {
    case 'name_not_allowed':
      return "That name isn't allowed. Try another.";
    case 'invalid':
      return 'Names can be 1 to 40 characters.';
    case 'lists_full':
      return 'You have 50 lists, the most you can keep. Delete one to make another.';
    case 'list_full':
      return 'This list has 200 climbs, the most it can hold.';
    case 'rate_limited':
      return "You've made a lot of lists in the last hour. Try again later.";
    case 'climb_retired':
      return 'This climb is no longer on the wall.';
    case 'not_found':
      return "This list isn't available.";
    case 'climb_not_found':
      return "This climb isn't available.";
    default:
      return FALLBACK;
  }
}

export const countLine = (n: number): string => `${n} ${n === 1 ? 'climb' : 'climbs'}`;
export const listVisibility = (n: number, isPublic: boolean): string => `${countLine(n)} · ${isPublic ? 'Public' : 'Private'}`;

export const listPath = (id: string): string => `/lists/${encodeURIComponent(id)}`;

/** The link a share carries: the app's own origin in a browser, the site's address in the iOS and Android apps. */
export const listShareUrl = (id: string, env: { native: boolean; origin: string; apiBase: string }): string =>
  `${env.native ? env.apiBase : env.origin}${listPath(id)}`;
