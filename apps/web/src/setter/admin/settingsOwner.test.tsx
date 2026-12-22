// D15: the gym's name and time zone are the owner's; a head setter sees them, and edits address and rotation.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SettingsForm } from './GymSettingsScreen';

const start = { name: 'Silver Street', timezone: 'America/Chicago', address: null, staleWeeks: 8 };
const render = (owner?: boolean) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <SettingsForm slug="sst" start={{ ...start, owner }} />
    </QueryClientProvider>,
  );

describe('gym settings form', () => {
  it('shows a head setter the name and time zone as text', () => {
    const html = render(false);
    expect(html).toContain('Silver Street');
    expect(html).toContain('America/Chicago');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('value="Silver Street"');
    expect(html).toContain('Default rotation');
  });

  it('reads a server that doesn’t say as not the owner', () => {
    expect(render(undefined)).not.toContain('<select');
  });

  it('lets the owner change both', () => {
    const html = render(true);
    expect(html).toContain('<select');
    expect(html).toContain('value="Silver Street"');
  });
});
