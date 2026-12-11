import { theIfNamed } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { thanksLine } from '../safety/ReportSheet';
import { ApiError } from '../session';
import { LINK, NOTE_LABEL, NOTE_PLACEHOLDER, THANKS, TITLE, intro, sendError } from './copy';

describe('missing climb copy', () => {
  it('has the plain strings', () => {
    expect(LINK).toBe('Report a missing climb');
    expect(TITLE).toBe('Report a missing climb');
    expect(NOTE_LABEL).toBe('Note (optional)');
    expect(NOTE_PLACEHOLDER).toBe('Colour, grade, where on the wall');
    expect(THANKS).toBe('Thanks. Sent to the gym team.');
    expect(THANKS).toBe(thanksLine('climb'));
  });
  it('names the wall, with the article only where the table has one', () => {
    for (const n of ['Comp Wall 15', 'Zone 5', 'Some New Wall']) expect(intro(n)).toBe(`Tell the gym team a climb on ${theIfNamed(n)} isn't in the app.`);
    expect(intro('Some New Wall')).toBe("Tell the gym team a climb on Some New Wall isn't in the app.");
  });
  it('maps each error to a plain line', () => {
    expect(sendError(new ApiError(400, 'note_not_allowed'))).toBe('That note has words that aren\'t allowed. Change them and try again.');
    expect(sendError(new ApiError(400, 'invalid', 'note'))).toBe('Notes can be up to 200 characters, with no hidden characters.');
    expect(sendError(new ApiError(429, 'rate_limited'))).toBe("You've sent a lot of these. Try again later.");
    expect(sendError(new ApiError(403, 'suspended'))).toBe("Your account can't send reports right now.");
    expect(sendError(new ApiError(404, 'wall_not_found'))).toBe("This wall isn't in the app anymore.");
    expect(sendError(new ApiError(404, 'gym_not_found'))).toBe("This wall isn't in the app anymore.");
    const generic = "Couldn't send. Check your connection and try again.";
    expect(sendError(new ApiError(400, 'invalid', 'gym'))).toBe(generic);
    expect(sendError(new ApiError(500, 'failed'))).toBe(generic);
    expect(sendError(new TypeError('Failed to fetch'))).toBe(generic);
  });
});
