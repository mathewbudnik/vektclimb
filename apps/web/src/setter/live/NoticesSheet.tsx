// The setter inbox: notices newest first, each opening the board, wall or tasks it is about. Opening one marks it read.
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { pill } from '../../design/pill';
import { LIVE_KEYS, markRead, useNotices } from '../apiLive';
import { Sheet } from '../Sheet';
import { PushSettings } from './PushSettings';

/** "just now", "5 min ago", "3 h ago", else the date. */
export function ago(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function NoticesSheet({ slug, onClose }: { slug: string; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const list = useNotices(slug, true);
  const [settings, setSettings] = useState(false);
  const settle = (unread: number) => {
    qc.setQueryData(LIVE_KEYS.unread(slug), unread);
    void qc.invalidateQueries({ queryKey: LIVE_KEYS.notices(slug) });
  };
  const open = async (id: string, link: string, read: boolean) => {
    if (!read) settle(await markRead(slug, [id]).catch(() => qc.getQueryData<number>(LIVE_KEYS.unread(slug)) ?? 0));
    onClose();
    await navigate({ href: link });
    void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'setter' && q.queryKey[1] !== 'live' }); // the same screen may already be open
    // the board scrolls itself to a #wall- hash once it has drawn
  };
  if (settings) return <PushSettings onClose={() => setSettings(false)} />;
  const notices = list.data?.notices ?? [];
  const unread = list.data?.unread ?? 0;
  return (
    <Sheet
      label="Notices"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" className={pill} onClick={() => setSettings(true)}>
            Push settings
          </button>
          {unread > 0 && (
            <button type="button" className={`${pill} flex-1`} onClick={() => void markRead(slug).then(settle)}>
              Mark all read
            </button>
          )}
        </div>
      }
    >
      <h2 className="text-[17px] font-semibold">Notices</h2>
      {list.isPending ? (
        <p className="text-[15px] text-fg-muted">Loading…</p>
      ) : list.isError ? (
        <p className="text-[15px] text-fg-muted">The notices didn’t load. Close this and try again.</p>
      ) : notices.length === 0 ? (
        <p className="text-[15px] text-fg-muted">Nothing yet. You’ll hear here when someone’s climb lands next to yours, you’re given a stretch or a task, or a wall you’re on changes.</p>
      ) : (
        <ul className="-mx-5 flex flex-col divide-y divide-hair border-y border-hair">
          {notices.map((n) => (
            <li key={n.id}>
              <button type="button" className="vekt-press flex w-full items-start gap-3 px-5 py-3 text-left" onClick={() => void open(n.id, n.link, n.read)}>
                <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-indigo'}`} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className={`text-[15px] ${n.read ? 'text-fg-muted' : 'font-semibold'}`}>{n.text}</span>
                  <span className="text-[13px] text-fg-muted">
                    {n.read ? '' : 'New · '}
                    {ago(n.createdAt)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
