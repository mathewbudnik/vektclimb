export type ChipState = 'idle' | 'sent' | 'flash';

const NEXT: Record<ChipState, ChipState> = { idle: 'sent', sent: 'flash', flash: 'idle' };

/** Tapping a climb in the wall sheet cycles idle, sent, flash, idle. */
export function nextChipState(state: ChipState): ChipState {
  return NEXT[state];
}
