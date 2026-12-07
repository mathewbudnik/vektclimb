import { describe, expect, it } from 'vitest';
import { clipContentType, clipProblem } from './media';

/** A stand-in File: clipProblem reads only name, type and size. */
const file = (name: string, type: string, size = 1_000_000) => ({ name, type, size }) as File;

const TOO_LONG = 'Up to 60 seconds: trim it in Photos first';
const TOO_BIG = 'Over 100 MB: trim it or record at 1080p';
const WRONG_TYPE = "This video type won't play here. Try an .mp4 or .mov";

describe('clipProblem', () => {
  it('accepts an mp4, a mov and a webm within the limits', () => {
    expect(clipProblem(file('a.mp4', 'video/mp4'), 24_000)).toBeNull();
    expect(clipProblem(file('IMG_4182.MOV', 'video/quicktime'), 60_000)).toBeNull();
    expect(clipProblem(file('a.webm', 'video/webm'), 1_000)).toBeNull();
  });

  it('allows up to 60.5 s and refuses anything longer', () => {
    expect(clipProblem(file('a.mp4', 'video/mp4'), 60_500)).toBeNull();
    expect(clipProblem(file('a.mp4', 'video/mp4'), 60_501)).toBe(TOO_LONG);
  });

  it('allows 100,000,000 bytes and refuses one more', () => {
    expect(clipProblem(file('a.mp4', 'video/mp4', 100_000_000), 10_000)).toBeNull();
    expect(clipProblem(file('a.mp4', 'video/mp4', 100_000_001), 10_000)).toBe(TOO_BIG);
  });

  it('refuses a type outside the list', () => {
    expect(clipProblem(file('a.avi', 'video/x-msvideo'), 10_000)).toBe(WRONG_TYPE);
    expect(clipProblem(file('a.mkv', ''), 10_000)).toBe(WRONG_TYPE);
  });

  it('accepts an empty type when the name ends .mov or .mp4', () => {
    expect(clipProblem(file('IMG_1.MOV', ''), 10_000)).toBeNull();
    expect(clipProblem(file('clip.mp4', ''), 10_000)).toBeNull();
  });

  it('treats an unknown length (0) as fine', () => {
    expect(clipProblem(file('a.mp4', 'video/mp4'), 0)).toBeNull();
  });
});

describe('clipContentType', () => {
  it('sends the file type, or one from the name when the type is empty', () => {
    expect(clipContentType(file('a.mp4', 'video/mp4'))).toBe('video/mp4');
    expect(clipContentType(file('IMG_1.MOV', ''))).toBe('video/quicktime');
    expect(clipContentType(file('a.mp4', ''))).toBe('video/mp4');
    expect(clipContentType(file('a.avi', 'video/x-msvideo'))).toBeNull();
  });
});
