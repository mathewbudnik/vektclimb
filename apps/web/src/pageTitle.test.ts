import { describe, expect, it } from 'vitest';
import { pageTitle } from './pageTitle';

describe('pageTitle', () => {
  it('names the map VEKT alone', () => expect(pageTitle('/')).toBe('VEKT'));

  it('names each climber page before VEKT', () => {
    expect(pageTitle('/climb/abc')).toBe('Climb · VEKT');
    expect(pageTitle('/settings')).toBe('Settings · VEKT');
    expect(pageTitle('/settings/delete')).toBe('Delete account · VEKT');
    expect(pageTitle('/lists')).toBe('Lists · VEKT');
    expect(pageTitle('/lists/l1')).toBe('List · VEKT');
    expect(pageTitle('/spray/w1/holds')).toBe('Spray wall · VEKT');
    expect(pageTitle('/profile/')).toBe('Profile · VEKT');
  });

  it('names setter pages before VEKT setter', () => {
    expect(pageTitle('/setter')).toBe('VEKT setter');
    expect(pageTitle('/setter/sst')).toBe('VEKT setter');
    expect(pageTitle('/setter/sst/assignment')).toBe('Assignment · VEKT setter');
    expect(pageTitle('/setter/sst/walls/new')).toBe('Add a wall · VEKT setter');
    expect(pageTitle('/setter/sst/wall/w1/reset')).toBe('Reset · VEKT setter');
  });

  it('falls back to VEKT for an unknown path', () => {
    expect(pageTitle('/nowhere')).toBe('VEKT');
    expect(pageTitle('/constructor')).toBe('VEKT');
    expect(pageTitle('/setter/sst/nowhere')).toBe('VEKT setter');
  });
});
