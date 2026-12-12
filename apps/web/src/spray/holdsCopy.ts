// Plain words for the hold editor: counts, prompts and one line per refused or failed save.
import { gradeLabelOf, type SprayHoldCheck } from '@vekt/shared';
import type { Mode } from './gesture';

export const holdCount = (n: number): string => (n === 1 ? '1 hold' : `${n} holds`);
export const unsaved = (n: number): string => (n === 1 ? '1 unsaved change' : `${n} unsaved changes`);

const codeOf = (e: unknown): string => (typeof e === 'object' && e !== null && typeof (e as { code?: unknown }).code === 'string' ? (e as { code: string }).code : '');
const MAX_LINE = 'A photo can have up to 600 holds.';

export function saveError(e: unknown): string {
  switch (codeOf(e)) {
    case 'holds_changed':
      return 'Someone else saved holds on this photo after you opened it.';
    case 'not_current':
      return 'This wall has a newer photo now. Holds can only be marked on the current photo.';
    case 'not_published':
      return 'Publish this photo before marking holds.';
    case 'invalid': {
      const { index, reason } = e as { index?: unknown; reason?: unknown };
      const n = typeof index === 'number' ? index + 1 : 0;
      if (reason === 'crosses') return `Hold ${n} crosses over itself. Move its points apart and save again.`;
      if (reason === 'small') return `Hold ${n} is too small. Make it bigger and save again.`;
      if (reason === 'large') return `Hold ${n} is too big. Make it smaller and save again.`;
      if (reason === 'too_many') return MAX_LINE;
      return "Some holds couldn't be saved. Undo the last change and try again.";
    }
    case 'too_large':
      return MAX_LINE;
    case 'rate_limited':
      return 'This gym has saved holds 60 times in the last hour. Try again later.';
    case 'not_staff':
      return "Only this gym's staff can mark holds.";
    case 'suspended':
      return "Your account can't save holds right now.";
    default:
      return "Couldn't save. Check your connection and try again. Your changes are still on this phone.";
  }
}

export const restorePrompt = 'You have unsaved holds on this phone from earlier. Restore them?';
export const leavePrompt = "You have changes that aren't saved yet. They stay on this phone, and you can restore them next time.";
export const loadTheirsConfirm = 'Load their holds? Your unsaved changes on this phone will be lost.';

export const viewerHelp = (mode: Mode): string =>
  `Pinch or use the zoom buttons to zoom. Drag to move around.${mode === 'edit' ? ' Tap the photo to add a hold. Tap a hold to change it.' : ''}`;

export const findingShape = 'Finding the shape';
export const shapeFound = 'Hold shape found.';
export const zoomHint = 'Zoom in to move a single point.';

// Taking holds off: what the check says before a save, and the buttons.
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
export const saveAnyway = 'Save anyway';
export const keepEditing = 'Keep editing';
export const checkFailed = "Couldn't check which problems use these holds.";

/** True when any problem, draft or unseen problem uses the holds: the editor then asks before saving. */
export const shouldWarn = (c: Pick<SprayHoldCheck, 'total' | 'drafts' | 'others'>): boolean => c.total + c.drafts + c.others > 0;

/** `removed` holds are coming off, and `total` listed problems use them. Only drafts or unseen problems use them when `total` is 0. */
export const holdCheckHeadline = (removed: number, total: number): string =>
  total > 0
    ? `You're taking off ${plural(removed, 'hold')} used by ${plural(total, 'problem')}. The problems stay, with those holds shown as taken off the wall.`
    : `You're taking off ${plural(removed, 'hold')}. The problems that use them stay, with those holds shown as taken off the wall.`;

/** One row per listed problem, then what the list leaves out. */
export function holdCheckLines(c: SprayHoldCheck): string[] {
  const rows = c.problems.map((p) => `${p.name} · ${gradeLabelOf(p.grade, 'boulder')} · ${plural(p.sends, 'send')} · uses ${p.holds} of them`);
  const more = c.total - c.problems.length;
  if (more > 0) rows.push(`And ${more} more.`);
  if (c.drafts > 0) rows.push(`${plural(c.drafts, 'draft')} also ${c.drafts === 1 ? 'uses' : 'use'} them.`);
  if (c.others > 0) rows.push(`${c.others} more ${c.others === 1 ? "problem you can't see uses" : "problems you can't see use"} them.`);
  return rows;
}

// Copying the last photo's outlines.
export const copyHoldsButton = 'Copy holds from the last photo';
export const copyHoldsNote = 'Use this only if the new photo was taken from the same spot. You can undo it.';
export const copiedLine = (n: number): string => `Copied ${plural(n, 'hold')}. Check each one, then save.`;
