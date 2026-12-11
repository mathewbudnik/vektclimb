import { describe, expect, it } from 'vitest';
import type { SetterRopes } from '@vekt/shared';
import { kindIfKnown } from './apiRopes';

describe('kindIfKnown', () => {
  it('is null until the ropes read is in, then the wall’s kind', () => {
    expect(kindIfKnown(undefined, 'r')).toBeNull();
    const ropes = { walls: [{ id: 'r', kind: 'rope' }] } as unknown as SetterRopes;
    expect(kindIfKnown(ropes, 'r')).toBe('rope');
    expect(kindIfKnown(ropes, 'b')).toBe('boulder');
  });
});
