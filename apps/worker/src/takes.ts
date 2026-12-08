// takesFrom: the walls a log just took from a real climber (not a claim, not a character), for the capture moment.
import type { LayerDiff, LogTake } from '@vekt/shared';

export function takesFrom(diffs: LayerDiff[], userId: string): Omit<LogTake, 'heldSince'>[] {
  const takes: Omit<LogTake, 'heldSince'>[] = [];
  for (const d of diffs) {
    const prev = d.before?.holder;
    if (!d.flipped || d.after.unitKind !== 'wall' || d.after.holder?.userId !== userId) continue;
    if (!prev || prev.userId === userId || prev.character) continue;
    const live = (id: string) => d.after.standings.find((s) => s.userId === id)?.live ?? 0;
    takes.push({
      wallId: d.after.unit,
      // Ink passes through as the layer has it: null is a hidden climber (grey), absent is their default ink, as on the map.
      from: { userId: prev.userId, name: prev.displayName.trim() || 'Someone', ...(prev.ink !== undefined ? { ink: prev.ink } : {}) },
      mine: live(userId),
      theirs: live(prev.userId),
    });
  }
  return takes;
}
