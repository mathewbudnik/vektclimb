import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CID, logOf } from './socialFixtures';

const noop = async () => ({});
vi.mock('./useSocial', () => ({ useLogActions: () => ({ log: noop, edit: noop, undo: noop, removeQueued: noop }) }));
const { YourLogs, LogEditForm } = await import('./YourLogs');

const html = (el: React.ReactElement) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const props = { problemId: 'p1', publishedAt: Date.UTC(2026, 10, 20, 18), onQueueChange: () => {} };

describe('YourLogs', () => {
  it('renders nothing with no logs', () => {
    expect(html(<YourLogs {...props} logs={[]} pending={[]} />)).toBe('');
  });
  it('lists your logs with Edit and Undo, and a waiting one without Edit', () => {
    const h = html(
      <YourLogs
        {...props}
        logs={[logOf({ id: 'l2', result: 'flash', tries: 1, day: '2026-12-09' }), logOf({ id: 'l3', result: 'send', tries: 3 }), logOf({ id: 'l4', result: 'attempt', tries: 2, day: '2026-12-08' })]}
        pending={[{ userId: 'u1', problemId: 'p1', body: { clientId: CID, result: 'send' }, at: 1 }]}
      />,
    );
    const t = text(h);
    expect(t).toContain('Your logs');
    expect(t).toContain('Flashed · Wed 9 Dec');
    expect(t).toContain('Sent · 3rd try · Wed 9 Dec');
    expect(t).toContain('Attempt · 2 tries · Tue 8 Dec');
    expect(t).toContain('Waiting to send');
    expect(h.match(/>Edit</g)).toHaveLength(3);
    expect(h.match(/>Undo</g)).toHaveLength(4);
    expect(h).toContain('<ul');
  });
  it('buttons are 44 px with the focus ring', () => {
    const h = html(<YourLogs {...props} logs={[logOf()]} pending={[]} />);
    for (const b of [...h.matchAll(/<button\b[^>]*>/g)].map((m) => m[0])) {
      expect(b).toContain('min-h-11');
      expect(b).toContain('focus-visible:outline-2');
    }
  });
});

describe('LogEditForm', () => {
  it('has the result, tries, When, note, Save and Cancel', () => {
    const h = html(<LogEditForm log={logOf({ tries: 3, note: 'left hand' })} minDay="2026-11-20" today="2026-12-10" busy={false} error="" onSave={() => {}} onCancel={() => {}} />);
    expect(h).toContain('aria-label="When"');
    expect(h).toContain('aria-label="Tries"');
    expect(h).toContain('value="3"');
    expect(h).toContain('pattern="[0-9]*"');
    expect(h).toContain('left hand');
    for (const w of ['Sent', 'Flashed', 'Attempt', 'Save', 'Cancel']) expect(text(h)).toContain(w);
    expect(h).toContain('maxLength="500"');
  });
  it('shows an error line', () => {
    const h = html(<LogEditForm log={logOf()} minDay="2026-11-20" today="2026-12-10" busy={false} error="Couldn't save." onSave={() => {}} onCancel={() => {}} />);
    expect(h).toContain('role="alert"');
  });
});
