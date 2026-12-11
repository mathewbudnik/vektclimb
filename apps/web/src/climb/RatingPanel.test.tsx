import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ClimbPage, ClimbRating } from '@vekt/shared';

const { RatingPanel, RatingView } = await import('./RatingPanel');
const { withRating, putRating, SAVE_FAILED } = await import('./useRating');
const { SHOWS_ONCE } = await import('./rating');
const { climbPageKey } = await import('./useClimbPage');

const rating = (over: Partial<ClimbRating> = {}): ClimbRating => ({
  canRate: true,
  canVoteGrade: true,
  mine: null,
  stars: null,
  grade: null,
  ...over,
});
const pageWith = (r: ClimbRating | null) => ({ id: 'c1', grade: 'V4', rating: r }) as unknown as ClimbPage;
const panel = (r: ClimbRating | null) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <RatingPanel p={pageWith(r)} />
    </QueryClientProvider>,
  );
const view = (r: ClimbRating, error: string | null = null) =>
  renderToStaticMarkup(<RatingView r={r} setGrade="V4" error={error} onStars={() => {}} onGrade={() => {}} />);

describe('RatingPanel visibility', () => {
  it('renders nothing for a signed-out viewer (rating null)', () => expect(panel(null)).toBe(''));
  it('renders nothing without a live send', () => expect(panel(rating({ canRate: false }))).toBe(''));
  it('renders the section with a live send', () => expect(panel(rating())).toContain('data-climb-rating'));
});

describe('RatingView', () => {
  it('has five 44px star targets, pressed on the saved value', () => {
    const html = view(rating({ mine: { stars: 4, gradeVote: null } }));
    expect(html.match(/data-star="\d"/g)).toHaveLength(5);
    expect(html.match(/min-h-11 w-11/g)).toHaveLength(5);
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="4 stars"/);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="1 star"');
    expect(html).toContain('Rate this climb');
  });
  it('shows no average or spread before a vote', () => {
    const html = view(rating());
    expect(html).not.toContain('Average');
    expect(html).not.toContain('votes in');
    expect(html).not.toContain('Climbers&#x27; votes');
  });
  it('shows the average and the spread after a vote with 3 or more', () => {
    const html = view(
      rating({
        mine: { stars: 4, gradeVote: 1 },
        stars: { average: 4.2, othersNeeded: 0 },
        grade: { othersNeeded: 0, softer: 1, asSet: 4, harder: 2 },
      }),
    );
    expect(html).toContain('Average 4.2');
    expect(html).toContain('Climbers&#x27; votes');
    expect(html).toContain('width:100%');
    expect(html).toContain('width:50%');
  });
  it('says when the numbers show below 3 others, with no count', () => {
    const html = view(rating({ mine: { stars: 4, gradeVote: 0 }, stars: { average: null, othersNeeded: 2 }, grade: { othersNeeded: 2, softer: null, asSet: null, harder: null } }));
    expect(html.match(new RegExp(SHOWS_ONCE, 'g'))).toHaveLength(2);
    expect(html).not.toContain('votes in');
    expect(html).not.toContain('Average');
  });
  it('reserves the count line height before and after a vote, and names the section by its one heading', () => {
    for (const html of [view(rating()), view(rating({ mine: { stars: 4, gradeVote: null }, stars: { average: null, othersNeeded: 3 } }))]) {
      expect(html).toMatch(/data-rating-stars-line[^>]*class="[^"]*min-h-5/);
      expect(html).not.toContain('aria-label="Rate this climb"');
      expect(html.match(/Rate this climb/g)).toHaveLength(1);
      expect(html).toMatch(/aria-labelledby="([^"]+)"[\s\S]*id="\1"/);
    }
  });
  it('hides the grade question when the grade is hidden', () => {
    const html = view(rating({ canVoteGrade: false }));
    expect(html).not.toContain('How did the grade feel?');
    expect(html).not.toContain('data-grade-vote');
  });
  it('offers three equal grade pills with the set grade named', () => {
    const html = view(rating({ mine: { stars: null, gradeVote: 0 } }));
    expect(html).toContain('How did the grade feel?');
    expect(html).toContain('Set V4');
    expect(html.match(/data-grade-vote/g)).toHaveLength(3);
    expect(html.match(/min-h-11 rounded-full/g)).toHaveLength(3);
    for (const w of ['Softer', 'As set', 'Harder']) expect(html).toContain(w);
    expect(html).toMatch(/data-grade-vote="0" aria-pressed="true"/);
  });
  it('shows a save error as an alert', () => expect(view(rating(), SAVE_FAILED)).toContain('role="alert"'));
  it('uses no game words', () => {
    const html = view(rating({ mine: { stars: 5, gradeVote: 1 }, stars: { average: 4, othersNeeded: 0 }, grade: { othersNeeded: 0, softer: 1, asSet: 1, harder: 3 } }));
    expect(html).not.toMatch(/XP|territory|scout|holder|tier|due/i);
  });
});

describe('cache update and request', () => {
  it('writes the answer into the page and leaves a missing page missing', () => {
    const r = rating({ mine: { stars: 3, gradeVote: null } });
    expect(withRating(pageWith(null), r)?.rating).toBe(r);
    expect(withRating(null, r)).toBeNull();
    expect(withRating(undefined, r)).toBeUndefined();
    expect(climbPageKey('c1')).toEqual(['climb-page', 'c1']);
  });
  it('PUTs the body and parses the answer; a refusal throws', async () => {
    const f = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => rating({ mine: { stars: 2, gradeVote: null } }) });
    vi.stubGlobal('fetch', f);
    const out = await putRating('c1', { stars: 2 });
    expect(out.mine?.stars).toBe(2);
    expect(f.mock.calls[0]?.[0]).toBe('/api/climbs/c1/rating');
    expect(f.mock.calls[0]?.[1]).toMatchObject({ method: 'PUT', body: JSON.stringify({ stars: 2 }) });
    f.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: 'no_send' }) });
    await expect(putRating('c1', { stars: 2, gradeVote: null })).rejects.toThrow('no_send');
    vi.unstubAllGlobals();
  });
});
