import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let mockData: unknown = { walls: [], canAdd: false, canEdit: false };
vi.mock('../spray/useSpray', () => ({ useSprayList: () => ({ isPending: false, isError: false, data: mockData, refetch: vi.fn() }) }));
vi.mock('../spray/AddSprayWallSheet', () => ({ AddSprayWallSheet: () => null }));
vi.mock('../spray/usePhotoUrl', () => ({ usePhotoUrl: (id: string | null) => ({ url: id ? `blob:${id}` : null, failed: false, retry: () => {} }) }));

const { SpraySection } = await import('./SpraySection');
const html = () => renderToStaticMarkup(<SpraySection slug="sst" gymName="Silver Street" go={() => {}} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const wall = (over: Record<string, unknown> = {}) => ({ id: 'w1', name: '40° wall', angleDeg: 40, problemCount: 128, status: 'published', photo: { id: 'p1', width: 4, height: 3, version: 1 }, ...over });

describe('SpraySection', () => {
  it('says plainly when the gym has no spray walls, with no links', () => {
    mockData = { walls: [], canAdd: false, canEdit: false };
    expect(html()).toContain('No spray walls at Silver Street yet.');
    expect(html()).not.toContain('data-add-spray-wall');
    expect(html()).not.toContain('/spray/gym/');
  });

  it('a row per wall: photo thumb, name, climb count', () => {
    mockData = { walls: [wall(), wall({ id: 'w2', name: '30° wall', problemCount: 1, photo: null })], canAdd: false, canEdit: false };
    const h = html();
    expect(h).toContain('href="/spray/w1"');
    expect(h).toContain('data-spray-wall="w1"');
    expect(h).toContain('src="blob:p1"');
    expect(h.match(/<img /g)).toHaveLength(1);
    expect(text(h)).toContain('40° wall 128 climbs');
    expect(text(h)).toContain('30° wall 1 climb');
  });

  it('then Liked, Sent, Saved, My climbs, Leaderboard and Lists', () => {
    mockData = { walls: [wall()], canAdd: false, canEdit: false };
    const h = html();
    for (const show of ['liked', 'sent', 'saved', 'mine']) expect(h).toContain(`href="/spray/gym/sst/climbs?show=${show}"`);
    expect(h).toContain('href="/spray/gym/sst/leaderboard"');
    expect(h).toContain('href="/spray/gym/sst/lists"');
    const t = text(h);
    expect(t).toContain('Liked Sent Saved My climbs Leaderboard Lists');
  });

  it('staff: a draft wall says Draft, Add a spray wall, and no links until a wall is published', () => {
    mockData = { walls: [wall({ status: 'draft', photo: null })], canAdd: true, canEdit: true };
    const h = html();
    expect(text(h)).toContain('40° wall Draft');
    expect(h).toContain('data-add-spray-wall');
    expect(h).not.toContain('/spray/gym/');
    expect(h).not.toContain('data-spray-empty');
  });
});
