import { describe, expect, it } from 'vitest';
import { CommentBodySchema } from './feed';

describe('CommentBodySchema invisible text', () => {
  it.each([['zero-width only', '​​'], ['bidi override', 'nice ‮top'], ['bidi isolate', 'a⁦b']])('%s is refused', (_n, body) => {
    expect(CommentBodySchema.safeParse({ body }).success).toBe(false);
  });
  it('newlines, ZWJ emoji and variation selectors still post', () => {
    for (const body of ['line one\nline two', '👩‍🧗 sent it', '❤️']) expect(CommentBodySchema.safeParse({ body }).success).toBe(true);
  });
});
