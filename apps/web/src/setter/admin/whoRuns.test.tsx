// D13: who runs the gym, VEKT or Plastic, is set in Gym settings, by the owner only.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WhoRuns, openAreasLine } from './GymSettingsScreen';

const render = (access: { enabled: boolean; runByVekt: boolean } | null) => {
  const qc = new QueryClient();
  qc.setQueryData(['setter', 'me'], { email: 'owner@example.com', gyms: [] });
  if (access) qc.setQueryData(['setter', 'plastic-access', 'sst', 'owner@example.com'], access);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <WhoRuns slug="sst" name="SST" />
    </QueryClientProvider>,
  );
};

describe('who runs this gym', () => {
  it('shows nothing to anyone the owner-only probe doesn’t answer', () => {
    expect(render(null)).toBe('');
  });

  it('offers to run a Plastic gym in VEKT', () => {
    const html = render({ enabled: true, runByVekt: false });
    expect(html).toContain('Who runs this gym');
    expect(html).toContain('Run this gym in VEKT');
    expect(html).not.toContain('Hand back to Plastic');
  });

  it('offers to hand a VEKT gym back to Plastic', () => {
    const html = render({ enabled: true, runByVekt: true });
    expect(html).toContain('Hand back to Plastic');
    expect(html).not.toContain('Run this gym in VEKT');
  });

  it('says how many open areas stop a hand-back', () => {
    expect(openAreasLine(1)).toBe('Put back or publish 1 open area first.');
    expect(openAreasLine(3)).toBe('Put back or publish 3 open areas first.');
  });

  it('the map no longer carries the adopt card', () => {
    const src = readFileSync(new URL('../GymScreen.tsx', import.meta.url), 'utf8');
    expect(src).not.toContain('/adopt');
    expect(src).not.toContain('Run this gym in VEKT');
  });
});
