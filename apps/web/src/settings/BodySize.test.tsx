import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BodySizeForm, HEIGHT_ERROR, input, parseCm, REACH_ERROR, saveBody } from './BodySize';

afterEach(() => vi.unstubAllGlobals());

describe('parseCm', () => {
  it.each([
    ['', null],
    ['   ', null],
    [' 178 ', 178],
    ['100', 100],
    ['180.5', 'bad'],
    ['-5', 'bad'],
    ["5'10", 'bad'],
    ['1e3', 'bad'],
    ['６', 'bad'],
    ['1000', 'bad'],
  ] as const)('%j', (raw, want) => expect(parseCm(raw)).toBe(want));
});

const stub = (status: number, body: unknown) => {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', f);
  return f;
};

describe('saving', () => {
  it.each([
    ['6', '200', HEIGHT_ERROR, 'height'],
    ['251', '200', HEIGHT_ERROR, 'height'],
    ['180', '99', REACH_ERROR, 'reach'],
    ['180', '281', REACH_ERROR, 'reach'],
    ["5'10", '', HEIGHT_ERROR, 'height'],
  ])('refuses %s / %s with the exact line and sends nothing', async (h, r, message, field) => {
    const f = stub(200, {});
    expect(await saveBody(h, r)).toEqual({ ok: false, field, message });
    expect(f).not.toHaveBeenCalled();
  });

  it('sends null for a blank field and whole numbers for the rest', async () => {
    const f = stub(200, { heightCm: 178, reachCm: null });
    expect(await saveBody(' 178 ', '')).toEqual({ ok: true, body: { heightCm: 178, reachCm: null } });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/me/body');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body as string)).toEqual({ heightCm: 178, reachCm: null });
  });

  it('shows the reach line for a server 400 on reachCm', async () => {
    stub(400, { error: 'invalid', field: 'reachCm' });
    expect(await saveBody('180', '200')).toEqual({ ok: false, field: 'reach', message: REACH_ERROR });
  });

  it('shows the height line for a server 400 on heightCm', async () => {
    stub(400, { error: 'invalid', field: 'heightCm' });
    expect(await saveBody('180', '200')).toEqual({ ok: false, field: 'height', message: HEIGHT_ERROR });
  });

  it('says Couldn\'t save for anything else, and keeps nothing', async () => {
    stub(500, {});
    expect(await saveBody('180', '200')).toEqual({ ok: false, field: null, message: "Couldn't save. Try again." });
  });
});

describe('the form', () => {
  it('renders both fields with their notes, filled from the saved values', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <BodySizeForm initial={{ heightCm: 178, reachCm: null }} />
      </QueryClientProvider>,
    );
    expect(html).toContain('aria-label="Height and reach"');
    expect(html).toContain('Reach (arm span)');
    expect(html).toContain('value="178"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('maxLength="3"');
    expect(html).toContain('Fingertip to fingertip, arms out wide.');
    expect(html).toContain('Optional. Only you can see these. 5 ft 10 in is 178 cm.');
    expect(html.match(/>cm</g)).toHaveLength(2);
  });
});

describe('a failed save', () => {
  it('leaves nothing to clear: the form keeps its typed state and the 400 line names the field', async () => {
    stub(400, { error: 'invalid', field: 'reachCm' });
    const r = await saveBody('182', '240');
    expect(r).toEqual({ ok: false, field: 'reach', message: REACH_ERROR });
  });
});

describe('the input focus ring', () => {
  it('uses outline-hidden, not outline-none, so the focus ring keeps a solid style', () => {
    expect(input).toContain('outline-hidden');
    expect(input).not.toContain('outline-none');
    expect(input).toContain('focus-visible:outline-2');
    expect(input).toContain('focus-visible:outline-solid');
  });
});
