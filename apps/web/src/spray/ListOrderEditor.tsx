// Puts the rows of a list or the wall's gym lists in order with Move up and Move down buttons (no dragging, so a keyboard and a
// screen reader do everything a finger does). Nothing is sent until Save order. Game-free.
import { useEffect, useRef, useState } from 'react';
import { pill } from '../design/pill';
import { FOCUS_RING } from './chipStyle';
import { GLASS_FILL_TAP, GLASS_TAP, useSprayGlass } from './glass';
import { GLASS_GROUP } from './glassRows';
import { cancel, listError, moveDown, moveLabel, movedTo, moveUp, saveOrder } from './listsCopy';

const BTN = `${pill} px-4 disabled:opacity-40 ${FOCUS_RING}`;
const MOVE = `vekt-press inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-hair-strong px-3 text-[15px] font-semibold disabled:opacity-40 ${FOCUS_RING}`;
const MOVE_GLASS = `${GLASS_TAP} px-3!`;

/** One place up (-1) or down (1). At either end the order is returned as it was. */
export function moveItem<T>(order: T[], index: number, dir: -1 | 1): T[] {
  const to = index + dir;
  if (index < 0 || index >= order.length || to < 0 || to >= order.length) return order;
  const next = order.slice();
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}

export const orderChanged = (a: string[], b: string[]): boolean => a.length !== b.length || a.some((id, i) => id !== b[i]);

export function ListOrderEditor({ items, note, onSave, onCancel }: { items: { id: string; name: string }[]; note?: string; onSave: (ids: string[]) => Promise<void>; onCancel: () => void }) {
  // Map-first: the rows in the kit's card and glass pills, Save order filled. Off: unchanged.
  const glass = useSprayGlass();
  const [order, setOrder] = useState(items);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<{ id: string; dir: -1 | 1 } | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const ids = order.map((i) => i.id);
  const changed = orderChanged(items.map((i) => i.id), ids);

  // After a move the focus follows the row, on the same button, so the next press moves it again. At an end it goes to the other button.
  useEffect(() => {
    if (!focus) return;
    const i = order.findIndex((o) => o.id === focus.id);
    const atEnd = (focus.dir === -1 && i === 0) || (focus.dir === 1 && i === order.length - 1);
    buttons.current.get(`${focus.id}:${atEnd ? -focus.dir : focus.dir}`)?.focus();
    setFocus(null);
  }, [focus, order]);

  const move = (index: number, dir: -1 | 1) => {
    const item = order[index]!;
    setOrder(moveItem(order, index, dir));
    setStatus(movedTo(item.name, index + dir + 1));
    setFocus({ id: item.id, dir });
  };

  async function save() {
    if (busy || !changed) return;
    setBusy(true);
    setError('');
    try {
      await onSave(ids);
    } catch (e) {
      setError(listError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-order-editor className={glass ? 'flex flex-col gap-2 py-2' : 'flex flex-col gap-2 px-4 py-2'}>
      {note && <p className={glass ? 'px-4 text-[13px] text-fg-muted' : 'text-[13px] text-fg-muted'}>{note}</p>}
      <ol className={glass ? GLASS_GROUP : 'flex flex-col divide-y divide-hair border-y border-hair'}>
        {order.map((item, i) => (
          <li key={item.id} className={glass ? 'flex min-h-[52px] items-center gap-2 px-4 py-1' : 'flex min-h-11 items-center gap-2 py-1'}>
            <span className="min-w-0 flex-1 truncate text-[16px]">{item.name}</span>
            <button
              type="button"
              ref={(el) => void (el ? buttons.current.set(`${item.id}:-1`, el) : buttons.current.delete(`${item.id}:-1`))}
              aria-label={moveLabel(item.name, -1)}
              disabled={busy || i === 0}
              onClick={() => move(i, -1)}
              className={glass ? MOVE_GLASS : MOVE}
            >
              {moveUp}
            </button>
            <button
              type="button"
              ref={(el) => void (el ? buttons.current.set(`${item.id}:1`, el) : buttons.current.delete(`${item.id}:1`))}
              aria-label={moveLabel(item.name, 1)}
              disabled={busy || i === order.length - 1}
              onClick={() => move(i, 1)}
              className={glass ? MOVE_GLASS : MOVE}
            >
              {moveDown}
            </button>
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">{status}</p>
      {error && <p role="alert" className={glass ? 'px-4 text-[15px]' : 'text-[15px]'}>{error}</p>}
      <div className={glass ? 'flex flex-wrap gap-2 px-4' : 'flex flex-wrap gap-2'}>
        <button type="button" disabled={busy || !changed} onClick={() => void save()} className={glass ? GLASS_FILL_TAP : `${BTN} bg-fg text-bg`}>{saveOrder}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={glass ? GLASS_TAP : BTN}>{cancel}</button>
      </div>
    </div>
  );
}
