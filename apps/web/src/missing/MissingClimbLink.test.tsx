import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mockMe: { profileComplete: boolean } | undefined;
vi.mock('../session', () => ({ useMe: () => ({ data: mockMe }) }));

const { MissingClimbLink } = await import('./MissingClimbLink');
const html = () => renderToStaticMarkup(<MissingClimbLink gym="sst" wallId="w1" wallName="The Arch" />);

beforeEach(() => {
  mockMe = { profileComplete: true };
});

describe('MissingClimbLink', () => {
  it('shows the link for a signed-in climber with a finished profile', () => {
    const out = html();
    expect(out).toContain('data-missing-climb');
    expect(out).toContain('Report a missing climb');
    expect(out).toContain('min-h-11');
  });
  it('renders nothing signed out or with an unfinished profile', () => {
    mockMe = undefined;
    expect(html()).toBe('');
    mockMe = { profileComplete: false };
    expect(html()).toBe('');
  });
});
