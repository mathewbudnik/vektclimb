import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

const { MissingPage, OthersPage } = await import('./pages');

const noop = () => {};
const wrap = (el: React.ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>).replace(/&#x27;/g, "'");
const none = new Set<string>();

describe('A climb is missing (D23)', () => {
  it('is the last row of the other climbs, when the climber may send it', () => {
    const h = wrap(<OthersPage climbs={[]} sent={none} flashed={undefined} onOpen={noop} onMissing={noop} />);
    expect(h).toContain('A climb is missing');
    expect(h).toContain('data-missing-climb');
  });
  it('is not there for a climber who may not send it', () => {
    expect(wrap(<OthersPage climbs={[]} sent={none} flashed={undefined} onOpen={noop} />)).not.toContain('data-missing-climb');
  });
  it('the page is one field and one filled Send', () => {
    const h = wrap(<MissingPage gym="sst" wallId="w1" wallName="The Arch" onDone={noop} />);
    expect(h).toContain("isn't in the app");
    expect(h.match(/<input/g)).toHaveLength(1);
    expect(h).not.toContain('<textarea');
    expect(h).toContain('vekt-glass-fill');
    expect(h).toContain('>Send<');
  });
});
