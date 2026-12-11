import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let mockQuery = { isPending: true, fetchStatus: 'fetching' };
vi.mock('@tanstack/react-query', () => ({ useQuery: () => mockQuery }));
vi.mock('./GymContext', () => ({ useGym: () => ({ slug: 'sst' }) }));

const { useGymPayloadPending } = await import('./useGymPayload');

const Probe = () => <span>{String(useGymPayloadPending())}</span>;
const pending = (q: typeof mockQuery) => {
  mockQuery = q;
  return renderToStaticMarkup(<Probe />).includes('true');
};

describe('useGymPayloadPending', () => {
  it('is pending while the first request is in flight', () => {
    expect(pending({ isPending: true, fetchStatus: 'fetching' })).toBe(true);
  });
  it('is not pending once the gym has loaded or failed', () => {
    expect(pending({ isPending: false, fetchStatus: 'idle' })).toBe(false);
  });
  it('is not pending while the request is paused offline with nothing cached', () => {
    expect(pending({ isPending: true, fetchStatus: 'paused' })).toBe(false);
  });
});
