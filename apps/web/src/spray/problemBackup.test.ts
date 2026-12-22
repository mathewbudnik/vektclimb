import { describe, expect, it } from 'vitest';
import { initForm } from './problemForm';
import { clearBackup, readBackup, writeBackup } from './problemBackup';

const fake = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), size: () => m.size };
};
const H = '00000000-0000-4000-8000-000000000001';
const data = { form: { ...initForm(null), name: 'Mine' }, picks: [{ h: H, r: 'start' as const }] };

describe('problem backup', () => {
  it('keeps and returns work per scope, then clears it', () => {
    const s = fake();
    writeBackup('u1', 'new:w1', data, s);
    expect(readBackup('u1', 'new:w1', s)).toEqual(data);
    expect(readBackup('u1', 'new:w2', s)).toBeNull();
    clearBackup('u1', 'new:w1', s);
    expect(readBackup('u1', 'new:w1', s)).toBeNull();
    expect(s.size()).toBe(0);
  });
  it('gives the work back only to the person who left it, on a shared phone', () => {
    const s = fake();
    writeBackup('u1', 'new:w1', data, s);
    expect(readBackup('u2', 'new:w1', s)).toBeNull();
    clearBackup('u2', 'new:w1', s);
    expect(readBackup('u1', 'new:w1', s)).toEqual(data);
  });
  it('ignores damaged or odd data', () => {
    const s = fake();
    s.setItem('vekt.spray.problem.u1.new:w1', '{nope');
    expect(readBackup('u1', 'new:w1', s)).toBeNull();
    s.setItem('vekt.spray.problem.u1.new:w1', JSON.stringify({ form: 1, picks: 'x' }));
    expect(readBackup('u1', 'new:w1', s)).toBeNull();
  });
  it('never throws when storage is not there', () => {
    const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, removeItem: () => { throw new Error('no'); } };
    expect(() => writeBackup('u1', 'x', data, broken)).not.toThrow();
    expect(readBackup('u1', 'x', broken)).toBeNull();
    expect(() => clearBackup('u1', 'x', broken)).not.toThrow();
    expect(readBackup('u1', 'x', undefined)).toBeNull();
  });
});
