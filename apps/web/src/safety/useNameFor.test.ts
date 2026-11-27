import { describe, expect, it } from 'vitest';
import { nameFor, withOwnCrew } from './useNameFor';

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
  it('shows a player you reported as A climber, to you', () => {
    const reported = new Set(['bo', 'ana']);
    expect(nameFor('bo', 'Bo', me, crew, reported)).toBe('A climber');
    expect(nameFor('me', 'Mat', me, crew, new Set(['me']))).toBe('Mat');
    expect(nameFor('cy', 'Cy', me, crew, reported)).toBe('Cy');
  });
  it('keeps a reported crewmate by their real name, as the roster shows them', () => {
    expect(nameFor('ana', 'A climber', me, crew, new Set(['ana']))).toBe('Ana');
  });
});

describe('withOwnCrew', () => {
  const sides = { c1: { name: 'A crew', crew: true }, c2: { name: 'A crew', crew: true }, bo: { name: 'Bo', crew: false } };
  it('shows a member their own crew by its real name, even while it is hidden', () => {
    expect(withOwnCrew(sides, { id: 'c1', name: 'Bad Crew' })).toEqual({ ...sides, c1: { name: 'Bad Crew', crew: true } });
  });
  it('leaves every other side as the server sent it', () => {
    expect(withOwnCrew(sides, null)).toBe(sides);
    expect(withOwnCrew(sides, { id: 'c9', name: 'Elsewhere' })).toBe(sides);
    expect(withOwnCrew(sides, { id: 'c1', name: 'Bad Crew' }).c2!.name).toBe('A crew');
  });
});
