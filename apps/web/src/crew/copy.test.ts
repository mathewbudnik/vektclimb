import { describe, expect, it } from 'vitest';
import { openSeatsLine, wallCount } from './copy';

describe('wallCount', () => {
  it('counts with its unit', () => {
    expect(wallCount(3)).toBe('3 walls');
    expect(wallCount(1)).toBe('1 wall');
  });
  it('says so when there are none', () => {
    expect(wallCount(0)).toBe('No walls yet');
  });
});

describe('openSeatsLine', () => {
  it('is one line, singular when one is left', () => {
    expect(openSeatsLine(4)).toBe('4 open seats.');
    expect(openSeatsLine(1)).toBe('1 open seat.');
  });
  it('is null for a full crew', () => {
    expect(openSeatsLine(0)).toBeNull();
  });
});

import { heldSummary, wallsHeldBy } from './copy';

describe('held list counts', () => {
  const held = [
    { wall: 'Arch', tier: 'BASE', by: 'Mat', userId: 'u-mat' },
    { wall: 'Arch', tier: 'CORE', by: 'Mat', userId: 'u-mat' },
    { wall: 'Zone 4', tier: 'CORE', by: 'Ada', userId: 'u-ada' },
    { wall: 'Slab', tier: 'BASE', by: 'Ada', userId: 'u-ada2' }, // another member with the same name
  ];
  it('counts a wall held in two tiers once', () => {
    expect(heldSummary(held)).toEqual({ walls: 3, tiers: 2 });
    expect(heldSummary([])).toEqual({ walls: 0, tiers: 0 });
  });
  it('counts each member\'s distinct walls', () => {
    expect(wallsHeldBy(held, 'u-mat')).toBe(1);
    expect(wallsHeldBy(held, 'u-ada')).toBe(1);
    expect(wallsHeldBy(held, 'u-ada2')).toBe(1);
    expect(wallsHeldBy(held, 'u-cy')).toBe(0);
  });
  it('matches by id, so a private or held member whose walls read "A climber" still counts', () => {
    expect(wallsHeldBy([{ wall: 'Arch', tier: 'BASE', by: 'A climber', userId: 'u-mat' }], 'u-mat')).toBe(1);
  });
});

import { climbedText, crewError, crewInviteUrl, goalLine, goalSentence, inviteCodeIn, leaveQuestion, monthWord } from './copy';

describe('invite links', () => {
  it('reads the code from the address, digits only too, and nothing else', () => {
    expect(inviteCodeIn('?join=abc234')).toBe('ABC234');
    expect(inviteCodeIn('?join=234567')).toBe('234567');
    for (const s of ['', '?join=', '?join=ABC23', '?join=ABC201', '?join=%2Fabc23']) expect(inviteCodeIn(s)).toBeNull();
  });
  it('links to the site from the apps, whose own origin is not it', () => {
    expect(crewInviteUrl('ABC234', { native: false, origin: 'https://x.test', apiBase: 'https://site.test' })).toBe('https://x.test/you?join=ABC234');
    expect(crewInviteUrl('ABC234', { native: true, origin: 'capacitor://localhost', apiBase: 'https://site.test' })).toBe('https://site.test/you?join=ABC234');
  });
});

describe('the crew month in words', () => {
  const dec = { goal: 40, reachedOn: null, over: false, month: '2026-12', today: '2026-12-29' };
  it('says when the month ends: the weekday alone within six days', () => {
    expect(goalLine(dec)).toBe('Ends Thu');
    expect(goalLine({ ...dec, today: '2026-12-25' })).toBe('Ends Thu');
    expect(goalLine({ ...dec, today: '2026-12-24' })).toBe('Ends Thu, Dec 31');
  });
  it('says when it ended or was reached, and nothing with no goal', () => {
    expect(goalLine({ ...dec, over: true, today: '2027-01-02' })).toBe('Ended Thu, Dec 31');
    expect(goalLine({ ...dec, over: true, today: '2027-01-02', reachedOn: '2026-12-27' })).toBe('Reached Sun, Dec 27');
    expect(goalLine({ ...dec, goal: null })).toBeNull();
  });
  it('says when somebody last climbed, across a month too', () => {
    expect(climbedText('2026-12-29', '2026-12-29')).toBe('Climbed today');
    expect(climbedText('2026-12-31', '2027-01-01')).toBe('Climbed yesterday');
    expect(climbedText('2026-12-26', '2026-12-29')).toBe('Climbed Sat, Dec 26');
    expect(climbedText(null, '2026-12-29')).toBeUndefined();
  });
  it('names the month, and says until when its goal can change', () => {
    expect(monthWord('2027-01')).toBe('January');
    expect(goalSentence('2027-01', '2026-12-29')).toBe('How often will each of you climb? You can change this until Fri, Jan 1.');
    expect(goalSentence('2027-01', '2027-01-03')).toBe('How often will each of you climb? It stays the same until the month ends.');
  });
});

describe('leaving and errors', () => {
  const me = (days: number) => ({ userId: 'u', displayName: 'Mat', ink: 'pink' as const, you: true, days, lastDay: null });
  it('says what leaving does', () => {
    expect(leaveQuestion({ name: 'Slab Club', size: 5, members: [me(8)] })).toBe('Leave Slab Club? Your 8 days leave the total with you.');
    expect(leaveQuestion({ name: 'Slab Club', size: 5, members: [me(1)] })).toBe('Leave Slab Club? Your 1 day leaves the total with you.');
    expect(leaveQuestion({ name: 'Slab Club', size: 5, members: [me(0)] })).toBe('Leave Slab Club?');
    expect(leaveQuestion({ name: 'Slab Club', size: 1, members: [me(8)] })).toBe('Leave Slab Club? You are the last one, so it closes.');
  });
  it('words a refusal, an unknown one and no connection', () => {
    expect(crewError('crew_full')).toBe('That crew is full, 8 of 8.');
    expect(crewError('teapot')).toBe('Could not save. Try again.');
    expect(crewError(null)).toBe('No connection. Try again.');
  });
});
