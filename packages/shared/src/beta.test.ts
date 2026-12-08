import { describe, expect, it } from 'vitest';
import { BetaListSchema, betaTypeOf } from './beta';

describe('betaTypeOf', () => {
  it('lowercases and drops parameters', () => {
    expect(betaTypeOf('video/MP4')).toBe('video/mp4');
    expect(betaTypeOf('video/quicktime; codecs=hvc1')).toBe('video/quicktime');
  });
  it('rejects non-video types', () => {
    expect(betaTypeOf('text/html')).toBeNull();
  });
  it('ignores inherited Object.prototype keys', () => {
    expect(betaTypeOf('constructor')).toBeNull();
    expect(betaTypeOf('toString')).toBeNull();
  });
});

describe('BetaListSchema', () => {
  it('parses a sample', () => {
    const sample = {
      enabled: true,
      clips: [
        { id: 'c1', userId: 'u1', name: 'Sam', own: true, kind: 'send', durationMs: 12000, createdAt: 1, videoUrl: '/api/beta/c1/video', posterUrl: null },
      ],
    };
    expect(BetaListSchema.parse(sample)).toEqual(sample);
  });
});
