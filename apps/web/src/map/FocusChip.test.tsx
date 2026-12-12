import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FocusChip } from './ClimbsLeft';

const chip = (sent: boolean) => renderToStaticMarkup(<FocusChip at={[100, 100]} grade="V10" hex="#376bfb" reduced={false} sent={sent} />);

describe('the focused climb chip', () => {
  it('shows only the grade when not sent', () => {
    const html = chip(false);
    expect(html).toContain('V10');
    expect(html).not.toContain('data-focus-sent');
    expect(html).not.toContain('<path');
  });

  it('carries the check ahead of the grade when sent, still (it pulses only when it turns while on screen)', () => {
    const html = chip(true);
    expect(html).toContain('data-focus-sent="true"');
    expect(html).toContain('<path');
    expect(html).toContain('V10');
    expect(html).not.toContain('vekt-chip-sent');
    expect(html).not.toContain('vekt-stroke-draw');
  });
});
