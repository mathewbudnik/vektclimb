import { describe, expect, it } from 'vitest';
import { mapSides, nameFor, withOwnCrew, withoutReported } from './useNameFor';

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

describe('withoutReported', () => {
  const sides = { c1: { name: 'Low Tide', crew: true }, c2: { name: 'Night Shift', crew: true }, bo: { name: 'Bo', crew: false } };
  const none = new Set<string>();
  it('shows a crew you reported as "A crew" and a player you reported as "A climber", to you', () => {
    const out = withoutReported(sides, { player: new Set(['bo']), crew: new Set(['c2']), fa: none, comment: none, clip: none });
    expect(out).toEqual({ ...sides, c2: { name: 'A crew', crew: true }, bo: { name: 'A climber', crew: false } });
  });
  it('leaves the sides alone when you reported none of them', () => {
    expect(withoutReported(sides, { player: none, crew: new Set(['c9']), fa: none, comment: none, clip: none })).toBe(sides);
  });
  it('composes with withOwnCrew: your own crew keeps its name', () => {
    const out = withOwnCrew(withoutReported(sides, { player: none, crew: new Set(['c1']), fa: none, comment: none, clip: none }), { id: 'c1', name: 'Low Tide' });
    expect(out.c1!.name).toBe('Low Tide');
  });
});

describe('mapSides', () => {
  const none = { player: new Set<string>(), crew: new Set<string>(), fa: new Set<string>(), comment: new Set<string>(), clip: new Set<string>() };
  const sides = { me: { name: 'A climber', crew: false }, c1: { name: 'A crew', crew: true }, bo: { name: 'A climber', crew: false } };
  it('shows you your own solo side by your real name, even while it is held or private', () => {
    const out = mapSides(sides, none, { id: 'me', displayName: 'Mat', crewId: null }, null);
    expect(out.me!.name).toBe('Mat');
    expect(out.bo!.name).toBe('A climber');
  });
  it('shows your own crew by its real name only while you are still in it', () => {
    const crew = { id: 'c1', name: 'Bad Crew' };
    expect(mapSides(sides, none, { id: 'me', displayName: 'Mat', crewId: 'c1' }, crew).c1!.name).toBe('Bad Crew');
    // Signed out, or left: the cached crew is stale and must not name a held crew.
    expect(mapSides(sides, none, null, crew).c1!.name).toBe('A crew');
    expect(mapSides(sides, none, { id: 'me', displayName: 'Mat', crewId: null }, crew).c1!.name).toBe('A crew');
    expect(mapSides(sides, none, { id: 'me', displayName: 'Mat', crewId: 'c2' }, crew).c1!.name).toBe('A crew');
  });
  it('still hides what you reported', () => {
    expect(mapSides(sides, { ...none, player: new Set(['bo']) }, null, null).bo!.name).toBe('A climber');
    const named = { ...sides, bo: { name: 'Bo', crew: false } };
    expect(mapSides(named, { ...none, player: new Set(['bo']) }, { id: 'me', displayName: 'Mat', crewId: null }, null).bo!.name).toBe('A climber');
  });
});
