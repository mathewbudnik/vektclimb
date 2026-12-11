import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { PhotoError } from './photo';
import { angleLine, publishError, uploadError, wallCount, wallError, wallLinkLabel } from './copy';

describe('spray copy', () => {
  it('angle and link label', () => {
    expect(angleLine(40)).toBe('40°');
    expect(wallLinkLabel({ name: '30° wall', angleDeg: 30 })).toBe('30° wall · 30°');
  });
  it('wall count and the link label with it', () => {
    expect(wallCount(0)).toBe('No problems yet');
    expect(wallCount(1)).toBe('1 problem');
    expect(wallCount(12)).toBe('12 problems');
    expect(wallLinkLabel({ name: 'Steep', angleDeg: 40, problemCount: 12 })).toBe('Steep · 40° · 12 problems');
    expect(wallLinkLabel({ name: 'Steep', angleDeg: 40, problemCount: 1 })).toBe('Steep · 40° · 1 problem');
    expect(wallLinkLabel({ name: 'Steep', angleDeg: 40, problemCount: 0 })).toBe('Steep · 40° · No problems yet');
    expect(wallLinkLabel({ name: 'Steep', angleDeg: 40, problemCount: 0, status: 'draft' })).toBe('Steep · 40°');
  });
  it('uploadError', () => {
    const e = (code: string) => uploadError(new ApiError(400, code));
    expect(e('too_large')).toBe('This photo is too big. Try another one.');
    for (const c of ['unsupported_type', 'type_mismatch', 'not_image']) expect(e(c)).toBe("This file isn't a photo the app can use. Try a JPEG.");
    expect(e('metadata')).toBe("This photo has camera data the app can't remove. Take or choose it again in the app.");
    for (const c of ['bad_size', 'too_small']) expect(e(c)).toBe('This photo is too small. Use one at least 320 pixels on each side.');
    expect(e('unreadable')).toBe("This photo couldn't be read on this device. Try another one, or a JPEG.");
    expect(e('rate_limited')).toBe('This gym has uploaded 10 photos in the last hour. Try again later.');
    expect(e('suspended')).toBe("Your account can't upload right now.");
    expect(e('not_staff')).toBe("Only this gym's staff can add photos.");
    expect(e('whatever')).toBe("Couldn't upload. Check your connection and try again.");
    expect(uploadError(new TypeError('Failed to fetch'))).toBe("Couldn't upload. Check your connection and try again.");
  });
  it('uploadError reads the browser-side PhotoError codes', () => {
    expect(uploadError(new PhotoError('too_small'))).toContain('too small');
    expect(uploadError(new PhotoError('too_large'))).toContain('too big');
    expect(uploadError(new PhotoError('unreadable'))).toContain("couldn't be read");
  });
  it('wallError', () => {
    const e = (code: string) => wallError(new ApiError(409, code));
    expect(e('name_taken')).toBe('This gym already has a spray wall with that name.');
    expect(e('wall_limit')).toBe('This gym already has 2 spray walls. Retire one to add another.');
    expect(e('name_not_allowed')).toBe("That name has words that aren't allowed.");
    expect(e('invalid')).toBe('Names can be 1 to 40 characters. Angles are whole degrees from 0 to 70.');
    expect(e('angle_fixed')).toBe("The angle can't change once the wall is published.");
    expect(e('x')).toBe("Couldn't save. Check your connection and try again.");
  });
  it('publishError', () => {
    expect(publishError(new ApiError(409, 'no_photo'))).toBe('Upload a photo first.');
    expect(publishError(new ApiError(500, 'failed'))).toBe("Couldn't publish. Check your connection and try again.");
  });
  it('words a signed-out or unfinished-profile failure as the sign-in line', () => {
    for (const f of [uploadError, wallError, publishError]) {
      expect(f(new ApiError(401, 'unauthorized'))).toBe('Sign in to see this spray wall.');
      expect(f(new ApiError(403, 'profile_incomplete'))).toBe('Sign in to see this spray wall.');
    }
  });
  it('words a timeout and a too-narrow photo', () => {
    expect(uploadError(new ApiError(0, 'timeout'))).toBe('That took too long. Check your connection and try again.');
    expect(uploadError(new PhotoError('too_narrow'))).toBe('That photo is too narrow. Take one that shows more of the wall.');
  });
});
