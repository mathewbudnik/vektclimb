// Map-first (switch on): the spray leaderboard picks its period with the app's segmented control, not underlined tabs,
// and its rows sit in the kit's card with the kit's avatar; your row reads "You", not a purple band or a purple avatar.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const noop = () => {};
vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => true }));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => ({ isPending: false, isError: false, data: { id: 'u1', profileComplete: true } }) }));
const row = (over: Record<string, unknown>) => ({ rank: 1, userId: 'u2', name: 'Lena R', ink: null, sends: 41, hardest: 9, you: false, ...over });
const board = { isPending: false, isError: false, error: null, data: { rows: [row({}), row({ rank: 2, userId: 'u1', name: 'Me Myself', sends: 1, hardest: null, you: true })] } };
vi.mock('./leaderboardApi', () => ({ useSprayLeaderboard: () => ({ ...board, refetch: noop }) }));

const { GymLeaderboardView } = await import('./SprayGymPages');

describe('the spray leaderboard in glass', () => {
  it('a segmented period control, rows in the kit’s card, the kit’s avatar on every row, yours reads You', () => {
    // With a back, as the route gives it: the page is the glass layer.
    const h = renderToStaticMarkup(<GymLeaderboardView slug="sst" go={noop} back={<button type="button">Back</button>} />);
    expect(h).toContain('data-spray-glass');
    expect(h).toMatch(/role="radiogroup" aria-label="Period"/);
    expect(h).toMatch(/role="radio" aria-checked="true"[^>]*>.*?This month/s);
    expect(h).not.toContain('role="tab"');
    expect(h).toMatch(/<ol class="mx-4 overflow-hidden rounded-\[14px\][^"]*mt-3">/);
    expect(h).toContain('data-board-row="1"');
    expect(h).toMatch(/data-board-row="2" data-you=""/);
    expect(h.match(/data-avatar="md"/g)).toHaveLength(2);
    expect(h).not.toContain('data-avatar="you"');
    expect(h).toMatch(/data-board-row="2" data-you="".*?>You</s);
    expect(h).not.toContain('bg-yours-tint');
    expect(h).not.toContain('border-b border-hair');
  });
});
