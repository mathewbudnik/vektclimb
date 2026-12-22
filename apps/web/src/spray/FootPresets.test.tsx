import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const noop = () => {};
let q: { isPending: boolean; isError: boolean; data: { canEdit: boolean; presets: { id: string; label: string }[] } | undefined; refetch: () => void };
vi.mock('./useBrowse', () => ({ useFootRules: () => q, useFootRuleActions: () => ({ add: noop, remove: noop }) }));
const { FootPresets } = await import('./FootPresets');

const html = () => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><FootPresets wallId="w1" /></QueryClientProvider>);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => {
  q = { isPending: false, isError: false, data: { canEdit: true, presets: [{ id: 'a', label: 'Red feet' }, { id: 'b', label: 'Blue feet' }] }, refetch: noop };
});

describe('FootPresets', () => {
  it('shows nothing to a climber who is not staff, or while loading or on an error', () => {
    q.data = { canEdit: false, presets: [{ id: 'a', label: 'Red feet' }] };
    expect(html()).toBe('');
    q = { isPending: true, isError: false, data: undefined, refetch: noop };
    expect(html()).toBe('');
    q = { isPending: false, isError: true, data: undefined, refetch: noop };
    expect(html()).toBe('');
  });
  it('staff see the heading, the built-ins as text and each preset with Remove', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('Foot rules for this gym');
    expect(t).toContain('Always offered: Marked feet only, Any feet, Feet follow hands, No feet.');
    expect(t).toContain('Red feet');
    expect(t).toContain('Blue feet');
    expect(h.match(/>Remove</g)).toHaveLength(2);
    expect(h).toContain('aria-label="Remove Red feet"');
  });
  it('has a New foot rule field with a limit and an Add button', () => {
    const h = html();
    expect(h).toMatch(/<input[^>]*aria-label="New foot rule"[^>]*maxLength="30"/);
    expect(h).toMatch(/<button[^>]*>Add<\/button>/);
  });
  it('is a list of presets', () => {
    const h = html();
    expect(h).toContain('<ul');
    expect(h.match(/<li/g)).toHaveLength(2);
  });
  it('every button and field has 44 px and an inset focus ring', () => {
    for (const b of html().match(/<(?:button|input)[^>]*>/g) ?? []) {
      expect(b).toContain('min-h-11');
      expect(b).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('leaves no blank band above the staff photo tools that follow it', () => {
    expect(html()).not.toMatch(/<section[^>]*class="[^"]*pb-24/);
  });
  it('has no game words', () => {
    expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league|due|overdue)\b/i);
  });
});
