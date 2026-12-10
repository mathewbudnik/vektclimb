import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useGameOn } from './useGameOn';

function Probe() {
  return <span>{String(useGameOn())}</span>;
}

const shown = (seed?: { game: boolean }) => {
  const qc = new QueryClient();
  if (seed) qc.setQueryData(['gym', 'sst'], { gym: { game: seed.game } });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <Probe />
    </QueryClientProvider>,
  );
};

describe('useGameOn', () => {
  it('is false while the gym is loading', () => {
    expect(shown()).toContain('false');
  });
  it('is true when the gym has the game on', () => {
    expect(shown({ game: true })).toContain('true');
  });
  it('is false when the gym has the game off', () => {
    expect(shown({ game: false })).toContain('false');
  });
});
