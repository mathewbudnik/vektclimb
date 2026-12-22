import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BeltInfo } from './BeltInfo';

const render = (p: { onChange?: () => void; onStrip?: () => void }) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}>
      <BeltInfo id="c1" grade="V3" hex="#ff0000" zone="Zone 1" setAt={null} onClose={vi.fn()} {...p} />
    </QueryClientProvider>,
  );

describe('the opened belt card', () => {
  it('offers Strip from here beside Change, when it is given', () => {
    const html = render({ onChange: vi.fn(), onStrip: vi.fn() });
    expect(html).toContain('>Change<');
    expect(html).toContain('data-belt-strip');
    expect(html).toContain('>Strip from here<');
  });

  it('has no Strip from here where climbs can’t be changed', () => {
    const html = render({});
    expect(html).not.toContain('Strip from here');
    expect(html).not.toContain('>Change<');
  });
});
