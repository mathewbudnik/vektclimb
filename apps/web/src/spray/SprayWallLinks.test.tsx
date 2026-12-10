import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayWallList } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let q: { isPending: boolean; isError: boolean; data: SprayWallList | undefined };
vi.mock('./useSpray', () => ({ useSprayList: () => q, useSprayActions: () => ({ create: async () => ({}), save: async () => ({}) }) }));
const { SprayWallLinks } = await import('./SprayWallLinks');

const wall = (id: string, name: string, angleDeg: number, status: 'draft' | 'published' = 'published') => ({ id, name, angleDeg, symmetric: false, status, photo: null, problemCount: 0 });
const html = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <SprayWallLinks slug="sst" gymName="Momentum Silver Street" onOpen={() => {}} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => {
  q = { isPending: false, isError: false, data: { canEdit: false, canAdd: false, walls: [wall('a', '40° wall', 40), wall('b', '30° wall', 30)] } };
});

describe('SprayWallLinks', () => {
  it('renders nothing while loading, on error, and with no walls and no add', () => {
    q = { isPending: true, isError: false, data: undefined };
    expect(html()).toBe('');
    q = { isPending: false, isError: true, data: undefined };
    expect(html()).toBe('');
    q = { isPending: false, isError: false, data: { canEdit: false, canAdd: false, walls: [] } };
    expect(html()).toBe('');
  });
  it('lists the walls in order with their angle', () => {
    const h = html();
    expect(h).toContain('data-spray-walls');
    expect(h).toContain('data-spray-wall="a"');
    expect(text(h)).toContain('Spray walls');
    const t = text(h);
    expect(t.indexOf('40° wall · 40°')).toBeGreaterThan(-1);
    expect(t.indexOf('40° wall · 40°')).toBeLessThan(t.indexOf('30° wall · 30°'));
    expect(h).not.toContain('data-add-spray-wall');
    expect(h).toContain('min-h-11');
  });
  it('shows Add a spray wall only when staff can add', () => {
    q = { isPending: false, isError: false, data: { canEdit: true, canAdd: true, walls: [] } };
    const h = html();
    expect(h).toContain('data-add-spray-wall');
    expect(text(h)).toContain('Add a spray wall');
  });
  it('marks a draft for staff', () => {
    q = { isPending: false, isError: false, data: { canEdit: true, canAdd: false, walls: [wall('a', '40° wall', 40, 'draft')] } };
    expect(text(html())).toContain('40° wall · 40° · Draft');
  });
});
