import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CircuitProgress } from './CircuitProgress';

describe('CircuitProgress', () => {
  it('says how many are sent, with a bar at that share', () => {
    const h = renderToStaticMarkup(<CircuitProgress sent={2} count={5} />);
    expect(h.replace(/<[^>]*>/g, '')).toBe('2 of 5 sent');
    expect(h).toMatch(/<div[^>]*role="progressbar"[^>]*aria-valuenow="2"[^>]*aria-valuemax="5"/);
    expect(h).toContain('width:40%');
  });
  it('a full circuit fills the bar', () => {
    expect(renderToStaticMarkup(<CircuitProgress sent={5} count={5} />)).toContain('width:100%');
  });
  it('an empty circuit says so and has no bar', () => {
    const h = renderToStaticMarkup(<CircuitProgress sent={0} count={0} />);
    expect(h).toContain('No problems on this circuit you can see.');
    expect(h).not.toContain('progressbar');
  });
});
