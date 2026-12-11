import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
vi.mock('./useGymPage', () => ({ useGymPage: noop, usePostActions: () => ({ post: noop, remove: noop }) }));

const { PostBox, submitPost } = await import('./PostBox');

const html = (extra: { initialText?: string; initialError?: string } = {}) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <PostBox slug="sst" gymName="Momentum Silver Street" {...extra} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<!-- -->/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('PostBox', () => {
  it('renders the label, counter, note, and a disabled Post button', () => {
    const h = html();
    expect(h).toContain('Post to Momentum Silver Street');
    expect(h).toContain('maxLength="500"');
    expect(h).toContain('rows="4"');
    expect(h).toContain('aria-live="polite"');
    expect(text(h)).toContain('0/500');
    expect(text(h)).toContain("Climbers at Momentum Silver Street see this on the gym page. Posts can't be edited: delete one and post again to fix it.");
    expect(h).toMatch(/<button[^>]*disabled[^>]*>Post<\/button>/);
  });
});

describe('PostBox after a failure', () => {
  it('keeps the text and shows the error line', () => {
    const h = html({ initialText: 'Closed Monday', initialError: "Couldn't post. Check your connection and try again." });
    expect(h).toContain('Closed Monday');
    expect(h).toContain('role="alert"');
    expect(text(h)).toContain("Couldn't post. Check your connection and try again.");
    expect(text(h)).toContain('13/500');
    expect(h).not.toContain('disabled=""');
  });
});

describe('submitPost', () => {
  it('clears nothing and returns the error line when the post fails', async () => {
    const fail = (e: unknown) => submitPost(async () => { throw e; }, 'hello');
    expect(await fail(new ApiError(400, 'post_not_allowed'))).toBe("That post has words that aren't allowed. Change them and try again.");
    expect(await fail(new ApiError(429, 'rate_limited'))).toBe('This gym has posted 10 times in the last day. Try again later.');
    expect(await fail(new ApiError(403, 'not_staff'))).toBe("Only this gym's staff can post here.");
    expect(await fail(new TypeError('Failed to fetch'))).toBe("Couldn't post. Check your connection and try again.");
  });
  it('returns null on success', async () => {
    expect(await submitPost(async () => {}, 'hello')).toBeNull();
  });
});
