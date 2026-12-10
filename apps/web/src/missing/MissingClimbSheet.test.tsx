import { theIfNamed } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// A plain stub, not vi.fn: this vitest reports a rejecting mock as a failed test even when the caller catches it.
let failWith: unknown;
const sent: unknown[] = [];
vi.mock('./api', () => ({
  postMissingClimb: async (b: unknown) => {
    sent.push(b);
    if (failWith) throw failWith;
  },
}));

const { ApiError } = await import('../session');
const { MissingClimbSheet, requestFor, attempt } = await import('./MissingClimbSheet');

const html = (wallName = 'The Arch') => renderToStaticMarkup(<MissingClimbSheet gym="sst" wallId="w1" wallName={wallName} onDone={() => {}} />);

beforeEach(() => {
  failWith = undefined;
  sent.length = 0;
});

describe('MissingClimbSheet markup', () => {
  it('reads the intro for a named wall and for one outside the table', () => {
    for (const n of ['The Arch', 'Comp Wall 15', 'Some New Wall']) {
      expect(html(n).replace(/&#x27;/g, "'")).toContain(`Tell the gym team a climb on ${theIfNamed(n)} isn't in the app.`);
    }
  });
  it('has the labelled note field, the counter and Send', () => {
    const out = html();
    expect(out).toContain('Note (optional)');
    expect(out).toContain('Colour, grade, where on the wall');
    expect(out).toContain('maxLength="200"');
    expect(out).toContain('rows="3"');
    expect(out).toContain('0/200');
    expect(out).toContain('aria-live="polite"');
    expect(out).toContain('>Send<');
    expect(out).not.toContain('role="alert"');
    expect(out).not.toContain('role="status"');
  });
  it('uses an inset focus ring that shows', () => {
    expect(html()).toContain('focus-visible:outline-solid');
  });
});

describe('requestFor', () => {
  it('leaves note out when blank and trims it otherwise', () => {
    expect(requestFor('sst', 'w1', '')).toEqual({ gym: 'sst', wallId: 'w1' });
    expect('note' in requestFor('sst', 'w1', '  \n ')).toBe(false);
    expect(requestFor('sst', 'w1', '  orange V4  ')).toEqual({ gym: 'sst', wallId: 'w1', note: 'orange V4' });
  });
});

describe('attempt', () => {
  it('succeeds and sends the body', async () => {
    expect(await attempt({ gym: 'sst', wallId: 'w1' })).toEqual({ ok: true });
    expect(sent).toEqual([{ gym: 'sst', wallId: 'w1' }]);
    expect(Object.keys(sent[0] as object)).not.toContain('note');
  });
  const failures: [string, () => unknown, string][] = [
    ['note_not_allowed', () => new ApiError(400, 'note_not_allowed'), "That note has words that aren't allowed. Change them and try again."],
    ['invalid note', () => new ApiError(400, 'invalid', 'note'), 'Notes can be up to 200 characters, with no hidden characters.'],
    ['rate_limited', () => new ApiError(429, 'rate_limited'), "You've sent a lot of these. Try again later."],
    ['suspended', () => new ApiError(403, 'suspended'), "Your account can't send reports right now."],
    ['wall_not_found', () => new ApiError(404, 'wall_not_found'), "This wall isn't in the app anymore."],
    ['offline', () => new TypeError('Failed to fetch'), "Couldn't send. Check your connection and try again."],
  ];
  for (const [name, make, line] of failures) {
    it(`turns ${name} into its line`, async () => {
      failWith = make();
      expect(await attempt({ gym: 'sst', wallId: 'w1', note: 'keep me' })).toEqual({ ok: false, message: line });
    });
  }
});

describe('MissingClimbSheet done state', () => {
  it('shows the thanks line and Done', async () => {
    const { Sent } = await import('./MissingClimbSheet');
    const out = renderToStaticMarkup(<Sent onDone={() => {}} />);
    expect(out).toContain('role="status"');
    expect(out).toContain('Thanks. Sent to the gym team.');
    expect(out).toContain('>Done<');
  });
});
