import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let mockData: unknown = { walls: [], canAdd: false, canEdit: false };
vi.mock('../spray/useSpray', () => ({ useSprayList: () => ({ isPending: false, isError: false, data: mockData, refetch: vi.fn() }) }));
vi.mock('../spray/AddSprayWallSheet', () => ({ AddSprayWallSheet: () => null }));

const { SpraySection } = await import('./SpraySection');
const html = () => renderToStaticMarkup(<SpraySection slug="sst" gymName="Silver Street" go={() => {}} />);

describe('SpraySection', () => {
  it('says plainly when the gym has no spray walls', () => {
    mockData = { walls: [], canAdd: false, canEdit: false };
    expect(html()).toContain('No spray walls at Silver Street yet.');
    expect(html()).not.toContain('data-add-spray-wall');
  });

  it('lists each wall as a link, and Add a spray wall for staff', () => {
    mockData = { walls: [{ id: 'w1', name: 'Board', angleDeg: 40, problemCount: 3, status: 'published' }], canAdd: true, canEdit: true };
    const out = html();
    expect(out).toContain('href="/spray/w1"');
    expect(out).toContain('data-spray-wall="w1"');
    expect(out).toContain('data-add-spray-wall');
    expect(out).not.toContain('data-spray-empty');
  });
});
