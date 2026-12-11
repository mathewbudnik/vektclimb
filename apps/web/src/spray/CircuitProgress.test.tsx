import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CircuitProgress } from './CircuitProgress';

describe('CircuitProgress', () => {
  it('says how many are sent, with a bar at that share', () => {
    const h = renderToStaticMarkup(<CircuitProgress sent={2} count={5} />);
    expect(h.replace(/<[^>]*>/g, '')).toBe('2 of 5 sent');
    expect(h).toMatch(/<progress[^>]*value="2"[^>]*max="5"|<progress[^>]*max="5"[^>]*value="2"/);
  });
  it('a full circuit fills the bar', () => {
    expect(renderToStaticMarkup(<CircuitProgress sent={5} count={5} />)).toMatch(/<progress[^>]*value="5"/);
  });
  it('an empty circuit says so and has no bar', () => {
    const h = renderToStaticMarkup(<CircuitProgress sent={0} count={0} />);
    expect(h).toContain('No problems on this circuit you can see.');
    expect(h).not.toContain('<progress');
  });
});
