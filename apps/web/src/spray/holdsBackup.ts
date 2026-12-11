// Unsaved holds are copied to this phone after each change, so a killed tab doesn't lose work. One key per photo; nothing about people.
import { SprayHoldSchema, type SprayHold } from '@vekt/shared';

export type BackupStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type Backup = { baseVersion: number; holds: SprayHold[] };

const keyOf = (photoId: string) => `vekt.spray.holds.${photoId}`;
const defaultStorage = (): BackupStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function writeBackup(photoId: string, b: Backup, storage: BackupStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(keyOf(photoId), JSON.stringify({ photoId, baseVersion: b.baseVersion, holds: b.holds }));
  } catch {
    // Storage full or blocked: the editor still works, it just can't keep a copy.
  }
}

export function readBackup(photoId: string, storage: BackupStorage | null = defaultStorage()): Backup | null {
  try {
    const raw = storage?.getItem(keyOf(photoId));
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const { photoId: stored, baseVersion, holds } = v as Record<string, unknown>;
    if (stored !== photoId || !Number.isInteger(baseVersion) || (baseVersion as number) < 0 || !Array.isArray(holds)) return null;
    if (!holds.every((h) => SprayHoldSchema.safeParse(h).success)) return null;
    return { baseVersion: baseVersion as number, holds: holds as SprayHold[] };
  } catch {
    return null;
  }
}

export function clearBackup(photoId: string, storage: BackupStorage | null = defaultStorage()): void {
  try {
    storage?.removeItem(keyOf(photoId));
  } catch {
    // Nothing to do.
  }
}
