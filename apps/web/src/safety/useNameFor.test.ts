import { describe, expect, it } from 'vitest';
import { nameFor } from './useNameFor';

const me = { id: 'me', displayName: 'Mat' };
const crew = [{ userId: 'ana', displayName: 'Ana' }];

describe('nameFor', () => {
  it('shows you your own name even when you are private', () => {
    expect(nameFor('me', 'A climber', me, crew)).toBe('Mat');
  });
  it('shows a crewmate their real name', () => {
    expect(nameFor('ana', 'A climber', me, crew)).toBe('Ana');
  });
  it('shows everyone else the name the server sent', () => {
    expect(nameFor('bo', 'A climber', me, crew)).toBe('A climber');
    expect(nameFor('bo', 'Bo', null, [])).toBe('Bo');
  });
});
