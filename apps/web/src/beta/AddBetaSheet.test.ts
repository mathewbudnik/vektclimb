import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { postError } from './AddBetaSheet';

describe('postError', () => {
  it('names the refusals that retrying will not fix', () => {
    expect(postError(new ApiError(403, 'suspended')).text).toBe('Your account can’t post right now.');
    expect(postError(new ApiError(404, 'climb_not_found')).text).toBe('This climb is no longer on the wall.');
    expect(postError(new ApiError(503, 'disabled')).text).toBe('Beta isn’t available right now.');
  });

  it('keeps the generic line for everything else', () => {
    expect(postError(new ApiError(500, 'failed')).text).toBe('Couldn’t post. Try again.');
    expect(postError(new ApiError(0, 'network')).text).toBe('Couldn’t post. Try again.');
    expect(postError(new ApiError(403, 'profile_incomplete')).text).toBe('Couldn’t post. Try again.');
  });
});
