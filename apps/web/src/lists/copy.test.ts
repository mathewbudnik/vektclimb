import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { countLine, errorLine, listPath, listShareUrl, listVisibility } from './copy';

const FALLBACK = "Couldn't save. Check your connection and try again.";

describe('errorLine', () => {
  it.each([
    [new ApiError(400, 'name_not_allowed'), "That name isn't allowed. Try another."],
    [new ApiError(400, 'invalid', 'name'), 'Names can be 1 to 40 characters.'],
    [new ApiError(409, 'lists_full'), 'You have 50 lists, the most you can keep. Delete one to make another.'],
    [new ApiError(409, 'list_full'), 'This list has 200 climbs, the most it can hold.'],
    [new ApiError(429, 'rate_limited'), "You've made a lot of lists in the last hour. Try again later."],
    [new ApiError(409, 'climb_retired'), 'This climb is no longer on the wall.'],
    [new ApiError(403, 'suspended'), "Your account can't name lists right now."],
    [new ApiError(500, 'failed'), FALLBACK],
    [new ApiError(404, 'not_found'), "This list isn't available."],
    [new ApiError(404, 'climb_not_found'), "This climb isn't available."],
    [new TypeError('Failed to fetch'), FALLBACK],
    ['nope', FALLBACK],
  ])('%#', (e, line) => expect(errorLine(e)).toBe(line));
});

describe('count and visibility lines', () => {
  it('counts', () => {
    expect(countLine(0)).toBe('0 climbs');
    expect(countLine(1)).toBe('1 climb');
    expect(countLine(2)).toBe('2 climbs');
  });
  it('visibility', () => {
    expect(listVisibility(1, true)).toBe('1 climb · Public');
    expect(listVisibility(3, false)).toBe('3 climbs · Private');
  });
});

describe('links', () => {
  it('encodes the id', () => expect(listPath('a/b c')).toBe('/lists/a%2Fb%20c'));
  it('share url on the web is the origin plus the path', () => {
    expect(listShareUrl('L1', { native: false, origin: 'https://x.test', apiBase: 'https://vektclimb.com' })).toBe('https://x.test/lists/L1');
  });
  it('share url in the app uses the API base', () => {
    expect(listShareUrl('L1', { native: true, origin: 'capacitor://localhost', apiBase: 'https://vektclimb.com' })).toBe('https://vektclimb.com/lists/L1');
  });
});
