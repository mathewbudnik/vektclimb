// The setter inbox: notices newest first, each opening the board, wall or tasks it is about. Opening one marks it read.
// It sits at the top of the Gym tab (Notices); the shell's tab bar dots the Gym tab while any are unread.
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { LIVE_KEYS, latestUnread, markRead, useNotices } from '../apiLive';
import { Rows, rowLight } from '../fields';
import { PushSettings } from './PushSettings';

/** "just now", "5 min ago", "3 h ago", else the date. */
export function ago(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * The setter notices at the top of the Gym tab (owner 2026-12-17: notices at the top of the Gym tab, its tab icon dotted
 * while any are unread; no bell, no dot on the gym chip). Newest first, each opening the board, wall or tasks it is about;
 * opening one marks it read. With nothing unread it shows the newest three, read, so the list is still one tap away.
 */
export function Notices({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const list = useNotices(slug, true);
  const [settings, setSettings] = useState(false);
  const [all, setAll] = useState(false);
  const settle = (unread: number) => {
    qc.setQueryData(LIVE_KEYS.unread(slug), unread);
    void qc.invalidateQueries({ queryKey: LIVE_KEYS.notices(slug) });
  };
  const open = async (id: string, link: string, read: boolean) => {
    if (!read) settle(await markRead(slug, [id]).catch(() => latestUnread(qc, slug)));
    await navigate({ href: link });
    void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'setter' && q.queryKey[1] !== 'live' }); // the same screen may already be open
    // the board scrolls itself to a #wall- hash once it has drawn
  };
  const notices = list.data?.notices ?? [];
  const unread = list.data?.unread ?? 0;
  const fresh = notices.filter((n) => !n.read);
  const shown = all ? notices : fresh.length > 0 ? fresh : notices.slice(0, 3);
  return (
    <section data-notices aria-label="Notices" className="mx-4 mb-3 lg:mx-8">
      <div className="flex min-h-11 items-center gap-2">
        <h2 className="flex-1 text-[17px] font-semibold">
          Notices{unread > 0 && <span className="font-normal text-fg-muted"> · {unread} new</span>}
        </h2>
        {unread > 0 && (
          <button type="button" className="min-h-11 px-2 text-[15px] font-semibold text-[color:var(--setter-accent)]" onClick={() => void markRead(slug).then(settle)}>
            Mark all read
          </button>
        )}
      </div>
      {list.isPending ? (
        <p className="text-[15px] text-fg-muted">Loading…</p>
      ) : list.isError ? (
        <p className="text-[15px] text-fg-muted">The notices didn’t load. Reload and try again.</p>
      ) : notices.length === 0 ? (
        <p className="text-[15px] text-fg-muted">Nothing yet. You’ll hear here when someone’s climb lands next to yours, you’re given a stretch or a task, or a wall you’re on changes.</p>
      ) : (
        <Rows>
          {shown.map((n) => (
            <div key={n.id}>
              <button type="button" {...rowLight} data-notice={n.id} className="vekt-glass-row flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left" onClick={() => void open(n.id, n.link, n.read)}>
                <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-[var(--setter-accent)]'}`} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className={`text-[15px] ${n.read ? 'text-fg-muted' : 'font-semibold'}`}>{n.text}</span>
                  <span className="text-[13px] text-fg-muted">
                    {n.read ? '' : 'New · '}
                    {ago(n.createdAt)}
                  </span>
                </span>
              </button>
            </div>
          ))}
        </Rows>
      )}
      <div className="flex items-center gap-2 pt-1">
        {!all && shown.length < notices.length && (
          <button type="button" className="min-h-11 px-1 text-[15px] font-semibold text-fg-muted" onClick={() => setAll(true)}>
            All {notices.length} notices
          </button>
        )}
        <button type="button" className="ml-auto min-h-11 px-1 text-[15px] font-semibold text-fg-muted" onClick={() => setSettings(true)}>
          Push settings
        </button>
      </div>
      {settings && <PushSettings onClose={() => setSettings(false)} />}
    </section>
  );
}
