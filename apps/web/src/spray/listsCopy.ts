// Plain words for spray lists, circuits, benchmarks and saves. Game-free.
import { SPRAY_GYM_LISTS_MAX, SPRAY_LISTS_MAX, SPRAY_LIST_ITEMS_MAX, type SprayCircuitColor, type SprayListPage } from '@vekt/shared';

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// The wall's Lists section.
export const listsTitle = 'Lists';
export const loadingLists = 'Loading lists';
export const listsLoadError = "Couldn't load lists.";
export const tryAgain = 'Try again';
export const newList = 'New list';
export const newGymList = 'New gym list';
export const newCircuit = 'New circuit';
export const changeOrder = 'Change order';
export const emptyLists = 'No lists yet. Save a problem, or add it to a list from its page.';
export const problemsLine = (n: number, sent: number): string => `${plural(n, 'problem', 'problems')} · ${sent} sent`;
export const colourName = (c: SprayCircuitColor): string => cap(c);
export const circuitLine = (c: SprayCircuitColor): string => `${colourName(c)} circuit`;
export const benchLine = (n: number, sent: number, pastCount: number): string => `${problemsLine(n, sent)}${pastCount > 0 ? ` · ${n - pastCount} on the current photo` : ''}`;
export const savedLine = (n: number): string => (n === 0 ? 'Nothing saved yet' : plural(n, 'problem', 'problems'));
export const mineLine = (n: number, sent: number, isPublic: boolean): string => `${problemsLine(n, sent)} · ${isPublic ? 'Public' : 'Private'}`;

// The new list form.
export const listNameLabel = 'List name';
export const descriptionLabel = 'Description (optional)';
export const colourLegend = 'Colour';
export const makeList = 'Make list';
export const cancel = 'Cancel';

// Circuits and benchmarks.
export const circuitProgress = (sent: number, n: number): string => (n === 0 ? 'No problems on this circuit you can see.' : `${sent} of ${n} sent`);
export const benchmarkWord = 'Benchmark';

// The problem page.
export const saveWord = 'Save';
export const savedWord = 'Saved';
export const addToList = 'Add to list';
export const benchmarkStatus = (on: boolean): string => (on ? 'Marked as a benchmark.' : 'No longer a benchmark.');
export const offlineLists = "You're offline. Lists need a connection.";

// The Add to list sheet.
export const sheetTitle = 'Add to list';
export const yourLists = 'Your lists';
export const gymLists = 'Gym lists';
export const newListName = 'New list name';
export const sheetEmpty = 'You have no lists on this wall yet.';

// The list page.
export const savedTitle = 'Saved';
export const emptySaved = 'Nothing saved on this wall yet.';
export const emptyList = 'No problems on this list yet.';
export const missingList = "This list isn't available.";
export const signInList = 'Sign in to see this list.';
export const backToWall = 'Back to the wall';
export const backToMap = 'Back to the map';
export const pastVersion = 'Past version';
export const sentWord = 'Sent';
export const hiddenWord = 'Hidden by the gym';
export const openInProblems = 'Open in the problem list';
export const renameWord = 'Rename';
export const publicWord = 'Public';
export const shareWord = 'Share';
export const deleteList = 'Delete list';
export const deleteWord = 'Delete';
export const reportWord = 'Report this list';
export const privateNote = 'Only you can see this list. Make it public to share it.';
export const removeLabel = (name: string): string => `Remove ${name}`;
export const deleteAsk = (benchmarks: boolean): string => (benchmarks ? 'Delete the benchmark list? Every problem on it loses its Benchmark mark.' : "Delete this list? This can't be undone.");
export const loadingList = 'Loading the list';
export const listLoadError = "Couldn't load this list.";
export const anon = 'A climber';

type Kinded = Pick<SprayListPage, 'kind' | 'color' | 'own' | 'public' | 'owner'>;
/** The line under the title, or null on the Saved page. */
export function kindLine(p: Kinded): string | null {
  switch (p.kind) {
    case 'official':
      return 'Gym list';
    case 'circuit':
      return p.color ? circuitLine(p.color) : 'Circuit';
    case 'benchmarks':
      return "Benchmarks · Picked by the gym's setters";
    case 'personal':
      return p.own ? `Your list · ${p.public ? 'Public' : 'Private'}` : `List by ${p.owner?.name ?? anon}`;
    default:
      return null;
  }
}

// The order editor.
export const moveUp = 'Move up';
export const moveDown = 'Move down';
export const saveOrder = 'Save order';
export const moveLabel = (name: string, dir: -1 | 1): string => `Move ${name} ${dir === -1 ? 'up' : 'down'}`;
export const movedTo = (name: string, n: number): string => `${name} moved to ${n}.`;
export const benchFirst = 'Benchmarks always come first.';

const DEFAULT = "Couldn't save. Check your connection and try again.";

/** The worker's refusal in plain words. `gym` words the lists-full limit for a gym list. */
export function listError(e: unknown, gym = false): string {
  const o = (typeof e === 'object' && e !== null ? e : {}) as { code?: unknown; max?: unknown };
  const max = typeof o.max === 'number' ? o.max : undefined;
  switch (o.code) {
    case 'lists_full':
      return gym ? `This wall has ${max ?? SPRAY_GYM_LISTS_MAX} gym lists. Delete one first.` : `You have ${max ?? SPRAY_LISTS_MAX} lists. Delete one first.`;
    case 'list_full':
      return `This list has ${max ?? SPRAY_LIST_ITEMS_MAX} problems. Remove one first.`;
    case 'rate_limited':
      return 'Too many changes to lists in the last hour. Try again later.';
    case 'name_not_allowed':
      return "That name isn't allowed. Change it and try again.";
    case 'text_not_allowed':
      return "That description isn't allowed. Change it and try again.";
    case 'other_wall':
      return 'This problem is on a different wall.';
    case 'order_changed':
      return 'The list changed while you were ordering it. Here it is again.';
    case 'problem_hidden':
      return 'This problem is hidden by the gym.';
    case 'not_published':
      return 'Publish the problem first.';
    case 'suspended':
      return "Your account is suspended, so you can't name lists right now.";
    default:
      return DEFAULT;
  }
}

/** After this refusal the page reads the list again. */
export const refetchAfter = (e: unknown): boolean => typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'order_changed';
