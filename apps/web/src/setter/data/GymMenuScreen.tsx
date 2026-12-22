// /setter/$gym/gym-menu (admins): the gym info menu, KAYA's gym menu. A short list of items; each is a link, some text
// or a submenu of links and text. Setters can't change it. Climbers don't see it in VEKT yet. Each item is a row that
// opens its sheet (title, what it holds, its place in the list, Remove); the menu is saved as a whole with Save.
import { useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { MENU_KINDS, isMenuUrl, type GymMenu, type GymMenuEntry, type GymMenuItem, type GymMenuKind } from '@vekt/shared';
import { SheetRow } from '../../design/sheetKit';
import { useSetterGym } from '../api';
import { moved } from '../apiAdmin';
import { DATA_KEYS, saveGymMenu, useGymMenu } from '../apiData';
import { GlassButton } from '../../design/GlassButton';
import { RemixIcon } from '../../design/remixIcons';
import { Btn, Rows, Segmented, input } from '../fields';
import { BottomAction } from '../../design/foot';
import { AddButton, HeadAction } from '../frame';
import { Note, SetterShell } from '../SetterShell';
import { Sheet } from '../Sheet';

type Body = GymMenuEntry['body'];
type Kind = Body['type'] | 'submenu';

const MAX_ITEMS = 10;
const MAX_ENTRIES = 10;
const KIND_LABEL: Record<Kind, string> = { link: 'Link', text: 'Text', submenu: 'Submenu' };

const emptyBody = (type: Kind): GymMenuItem['body'] =>
  type === 'link' ? { type, url: '' } : type === 'text' ? { type, text: '' } : { type, items: [{ title: '', body: { type: 'link', url: '' } }] };

/** A new item of one of the five kinds, with its default title; a waiver starts as a link and the rest as text. */
export function newItem(kind: GymMenuKind): GymMenuItem {
  const title = MENU_KINDS.find((k) => k.kind === kind)!.title;
  return { id: crypto.randomUUID(), kind, title, body: emptyBody(kind === 'waiver' ? 'link' : 'text') };
}

function BodyFields({ body, label, onChange, kinds }: { body: GymMenuItem['body']; label: string; onChange: (b: GymMenuItem['body']) => void; kinds: Kind[] }) {
  return (
    <>
      <Segmented label={`${label} type`} value={body.type} options={kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))} onChange={(k) => body.type !== k && onChange(emptyBody(k))} />
      {body.type === 'link' && (
        <>
          <input type="url" className={input} aria-label={`${label} link`} placeholder="https://" value={body.url} onChange={(e) => onChange({ type: 'link', url: e.target.value.trim() })} />
          {body.url !== '' && !isMenuUrl(body.url) && <p className="text-[14px] text-ink-vermilion-text">Use a full web address starting with https://.</p>}
        </>
      )}
      {body.type === 'text' && (
        <textarea className={`${input} h-auto py-2`} rows={4} maxLength={2000} aria-label={`${label} text`} value={body.text} onChange={(e) => onChange({ type: 'text', text: e.target.value })} />
      )}
    </>
  );
}

function Entries({ title, entries, onChange }: { title: string; entries: GymMenuEntry[]; onChange: (e: GymMenuEntry[]) => void }) {
  const set = (i: number, e: GymMenuEntry) => onChange(entries.map((x, j) => (j === i ? e : x)));
  return (
    <ul className="flex flex-col gap-3 [&>*+*]:border-t [&>*+*]:border-white/[0.08] [&>*+*]:pt-3">
      {entries.map((e, i) => (
        <li key={i} className="flex flex-col gap-2">
          <input className={input} aria-label={`${title} entry ${i + 1} title`} placeholder="Title" maxLength={40} value={e.title} onChange={(ev) => set(i, { ...e, title: ev.target.value })} />
          <BodyFields body={e.body} label={`${title} entry ${i + 1}`} kinds={['link', 'text']} onChange={(b) => set(i, { ...e, body: b as Body })} />
          <Btn kind="danger" className="self-start" onClick={() => onChange(entries.filter((_, j) => j !== i))} disabled={entries.length <= 1}>
            Remove entry
          </Btn>
        </li>
      ))}
      {entries.length < MAX_ENTRIES && (
        <li>
          <Btn onClick={() => onChange([...entries, { title: '', body: { type: 'link', url: '' } }])}>
            <RemixIcon name="add" className="size-5" />
            Add an entry
          </Btn>
        </li>
      )}
    </ul>
  );
}

const complete = (b: Body) => (b.type === 'link' ? isMenuUrl(b.url) : b.text.trim().length > 0);

/** What an item holds, for its row: the link's address, Text, or how many entries a submenu has. */
const holds = (b: GymMenuItem['body']) =>
  b.type === 'link' ? (b.url ? b.url.replace(/^https:\/\//, '') : 'Link, no address yet') : b.type === 'text' ? 'Text' : `Submenu · ${b.items.length} ${b.items.length === 1 ? 'entry' : 'entries'}`;

/** One item's sheet. It changes the page's copy of the menu; Save on the page stores it. */
export function MenuItemSheet({ item, index, count, onChange, onMove, onRemove, onClose }: {
  item: GymMenuItem;
  index: number;
  count: number;
  onChange: (it: GymMenuItem) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const label = item.title || `Item ${index + 1}`;
  return (
    <Sheet label={`Menu item ${label}`} onClose={onClose}>
      <h2>{label}</h2>
      <input className={input} aria-label={`Item ${index + 1} title`} maxLength={40} value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} />
      <BodyFields body={item.body} label={label} kinds={['link', 'text', 'submenu']} onChange={(b) => onChange({ ...item, body: b })} />
      {item.body.type === 'submenu' && <Entries title={label} entries={item.body.items} onChange={(e) => onChange({ ...item, body: { type: 'submenu', items: e } })} />}
      <div className="flex flex-wrap items-center gap-2">
        <GlassButton lens={false} className="size-11 disabled:pointer-events-none disabled:opacity-30" aria-label={`Move ${item.title} up`} disabled={index === 0} onClick={() => onMove(-1)}>
          <RemixIcon name="arrowUp" className="size-5" />
        </GlassButton>
        <GlassButton lens={false} className="size-11 disabled:pointer-events-none disabled:opacity-30" aria-label={`Move ${item.title} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
          <RemixIcon name="arrowDown" className="size-5" />
        </GlassButton>
        <Btn kind="danger" className="ml-auto" onClick={onRemove}>
          Remove
        </Btn>
      </div>
      <p className="text-[14px] text-fg-muted">Changes here go into the menu; Save on the page stores it.</p>
    </Sheet>
  );
}
const itemOk = (it: GymMenuItem) =>
  it.title.trim().length > 0 &&
  (it.body.type === 'submenu' ? it.body.items.every((e) => e.title.trim().length > 0 && complete(e.body)) : complete(it.body));

export function GymMenuForm({ slug, start }: { slug: string; start: GymMenu }) {
  const qc = useQueryClient();
  const [items, setItems] = useState(start.items);
  const [saved, setSaved] = useState(JSON.stringify(start.items));
  const [adding, setAdding] = useState(false);
  // The item whose sheet is open.
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify(items) !== saved;
  const valid = items.every(itemOk);
  const edit = (next: GymMenuItem[]) => {
    setNote(null);
    setItems(next);
  };
  const set = (i: number, it: GymMenuItem) => edit(items.map((x, j) => (j === i ? it : x)));

  const submit = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await saveGymMenu(slug, { items: items.map((it) => ({ ...it, title: it.title.trim() })) });
      qc.setQueryData(DATA_KEYS.gymMenu(slug), r);
      setItems(r.items);
      setSaved(JSON.stringify(r.items));
      setNote({ ok: true, text: 'Saved.' });
    } catch {
      setNote({ ok: false, text: 'That didn’t save. Check each link starts with https:// and try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 px-4 py-5 lg:max-w-xl lg:px-8">
      <p className="text-[14px] text-fg-muted">Climbers don’t see this menu in VEKT yet.</p>
      {items.length === 0 && <p className="text-[15px] text-fg-muted">No menu items yet.</p>}
      {items.length > 0 && (
        <Rows>
          {items.map((it) => (
            <SheetRow
              key={it.id}
              title={it.title || 'Untitled item'}
              sub={itemOk(it) ? holds(it.body) : <span className="text-ink-vermilion-text">{it.title.trim() ? 'Needs a full https:// address' : 'Needs a title'}</span>}
              data={`menu-item-${it.id}`}
              onTap={() => setOpen(it.id)}
            />
          ))}
        </Rows>
      )}
      {(() => {
        const i = items.findIndex((x) => x.id === open);
        if (i < 0) return null;
        return (
          <MenuItemSheet
            item={items[i]!}
            index={i}
            count={items.length}
            onChange={(it) => set(i, it)}
            onMove={(by) => edit(moved(items, i, by))}
            onRemove={() => {
              edit(items.filter((_, j) => j !== i));
              setOpen(null);
            }}
            onClose={() => setOpen(null)}
          />
        );
      })()}
      <HeadAction>
        <AddButton label="Add an item" disabled={items.length >= MAX_ITEMS} onClick={() => setAdding(true)} />
      </HeadAction>
      {adding && (
        <Sheet label="Add an item" onClose={() => setAdding(false)}>
          <h2>Add an item</h2>
          <Rows name="Kind of item">
            {MENU_KINDS.map((k) => (
              <SheetRow
                key={k.kind}
                title={k.title}
                onTap={() => {
                  const it = newItem(k.kind);
                  edit([...items, it]);
                  setAdding(false);
                  setOpen(it.id);
                }}
              />
            ))}
          </Rows>
        </Sheet>
      )}
      <BottomAction>
        <Btn kind="fill" className="w-full" disabled={busy || !dirty || !valid} onClick={submit}>
          Save menu
        </Btn>
      </BottomAction>
      {!valid && <p className="text-[14px] text-fg-muted">Every item needs a title, and each link needs a full https:// address.</p>}
      {note && (
        <p className={`text-[15px] ${note.ok ? 'text-fg-muted' : 'text-ink-vermilion-text'}`} role={note.ok ? 'status' : 'alert'}>
          {note.text}
        </p>
      )}
    </div>
  );
}

export function GymMenuScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const menu = useGymMenu(slug);
  const title = 'Gym info menu';
  if (gym.isPending || menu.isPending) return <SetterShell column="lg:max-w-xl" title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell column="lg:max-w-xl" title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  if (gym.data.role !== 'admin') return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>Only admins can change the gym menu.</Note></SetterShell>;
  if (!menu.data) return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>The menu didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell column="lg:max-w-xl" gym={shell} title={title}>
      <GymMenuForm slug={slug} start={menu.data} />
    </SetterShell>
  );
}
