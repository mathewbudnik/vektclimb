import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WallSwipe, type SwipeClimb } from './WallSwipe';

const c = (id: string, done = true): SwipeClimb => ({ id, grade: 'V3', hex: '#2E9E5B', hex2: null, date: 'Dec 20', initials: 'SO', done, blank: false, name: `Green V3 ${id}` });
const noop = () => undefined;

describe('the swipe wall page in select mode', () => {
  const html = (picking?: ReadonlySet<string>) =>
    renderToStaticMarkup(<WallSwipe climbs={[c('a'), c('b')]} at="a" onAt={noop} onComplete={noop} onStatus={noop} busy={false} picking={picking} onPick={noop} bar={<div data-test-bar>Tag Strip Edit Delete</div>} />);

  it('marks the picked cards, hides the finished checks and swaps the main button for the bar', () => {
    const out = html(new Set(['b']));
    expect(out.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(out.match(/aria-pressed="false"/g)).toHaveLength(1);
    expect(out).toContain('data-picked="true"');
    expect(out).not.toContain('data-done');
    expect(out).toContain('data-test-bar');
    expect(out).not.toContain('Completed');
  });

  it('keeps the finished checks and the main button outside select mode', () => {
    const out = html();
    expect(out).not.toContain('aria-pressed');
    expect(out).toContain('data-done');
    expect(out).toContain('Completed');
    expect(out).not.toContain('data-test-bar');
  });
});
