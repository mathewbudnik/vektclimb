import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children: unknown; [k: string]: unknown }) => (
    <a href={to} {...(rest as object)}>{children as never}</a>
  ),
}));

type Me = { email: string; gyms: { slug: string; name: string; role: 'admin' | 'setter' }[] } | null | undefined;
let mockMe: Me;
vi.mock('../setter/api', () => ({ useSetterMe: () => ({ data: mockMe }) }));

const { SetterToolsEntry } = await import('./SetterToolsEntry');
const html = () => renderToStaticMarkup(<SetterToolsEntry />);

describe('SetterToolsEntry', () => {
  it('shows nothing while loading, signed out, or for a climber with no staff gyms', () => {
    for (const me of [undefined, null, { email: 'c@x.com', gyms: [] }] as Me[]) {
      mockMe = me;
      expect(html()).toBe('');
    }
  });

  it('shows nothing when the account is staff only at another gym', () => {
    mockMe = { email: 's@x.com', gyms: [{ slug: 'memorial', name: 'Memorial', role: 'setter' }] };
    expect(html()).toBe('');
  });

  it('links staff at the current gym to its setter tool', () => {
    mockMe = { email: 's@x.com', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] };
    const out = html();
    expect(out).toContain('href="/setter/sst"');
    expect(out).toContain('Setter tools');
    expect(out).toContain('Silver Street');
  });
});
