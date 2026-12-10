import { describe, expect, it } from 'vitest';
import { PRIVATE_NOTE, privateNote } from '../feed/cards/SessionCard';

describe('private session note', () => {
  it('keeps the walls clause with the game on', () => {
    expect(privateNote(true)).toBe(PRIVATE_NOTE);
    expect(PRIVATE_NOTE).toContain('Walls you take still show your name.');
  });

  it('drops the walls clause with the game off', () => {
    expect(privateNote(false)).toBe('Hidden from the feed.');
  });
});
