// Pure helpers for the one-sheet entry: what Done saves, and how a style tag reads on a chip.
import { SETTER_STATUS, type ClimbEdit, type SetterClimb } from '@vekt/shared';
import { editOf } from './api';

/** What Done saves: the spot and tags the setter chose, the climb's status raised to Complete (never lowered), everything else as it is. */
export const doneEdit = (climb: SetterClimb, patch: { pin: [number, number] | null; tags: string[] }): ClimbEdit => ({
  ...editOf(climb),
  pin: patch.pin,
  tags: patch.tags,
  status: Math.max(climb.status, SETTER_STATUS.COMPLETE),
});

/** "holds-crimp" is shown "crimp"; "movement-drop-knee" "drop knee". */
export const tagLabel = (tag: string): string => tag.split('-').slice(1).join(' ');
