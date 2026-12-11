import { beforeEach, describe, expect, it } from 'vitest';
import { clearBackup, readBackup, writeBackup, type BackupStorage } from './holdsBackup';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const holds = [{ id: uuid(1), points: [[0.1, 0.1], [0.2, 0.1], [0.15, 0.2]] as [number, number][] }];

let data: Map<string, string>;
let storage: BackupStorage;
beforeEach(() => {
  data = new Map();
  storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
});

describe('holdsBackup', () => {
  it('writes, reads and clears', () => {
    writeBackup('p1', { baseVersion: 3, holds }, storage);
    expect([...data.keys()]).toEqual(['vekt.spray.holds.p1']);
    expect(readBackup('p1', storage)).toEqual({ baseVersion: 3, holds });
    clearBackup('p1', storage);
    expect(readBackup('p1', storage)).toBeNull();
    expect(data.size).toBe(0);
  });
  it('holds no names and no ids of people', () => {
    writeBackup('p1', { baseVersion: 0, holds }, storage);
    expect(Object.keys(JSON.parse(data.get('vekt.spray.holds.p1')!)).sort()).toEqual(['baseVersion', 'holds', 'photoId']);
  });
  it('a corrupt value reads as none', () => {
    for (const bad of ['{not json', 'null', '[]', '{"baseVersion":"x","holds":[]}', '{"photoId":"p1","baseVersion":1,"holds":[{"id":"x","points":[]}]}', '{"photoId":"p1","baseVersion":1,"holds":5}']) {
      data.set('vekt.spray.holds.p1', bad);
      expect(readBackup('p1', storage)).toBeNull();
    }
  });
  it('a backup for another photo id is ignored', () => {
    writeBackup('p1', { baseVersion: 1, holds }, storage);
    data.set('vekt.spray.holds.p2', data.get('vekt.spray.holds.p1')!);
    expect(readBackup('p2', storage)).toBeNull();
    expect(readBackup('p1', storage)).not.toBeNull();
  });
  it('a storage that throws does not break the editor', () => {
    const broken: BackupStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(() => writeBackup('p1', { baseVersion: 0, holds }, broken)).not.toThrow();
    expect(readBackup('p1', broken)).toBeNull();
    expect(() => clearBackup('p1', broken)).not.toThrow();
  });
});
