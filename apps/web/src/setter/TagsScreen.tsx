// /setter/$gym/tags: the gym's climb tags, like Plastic's Settings → Tags. The 18 built-ins plus the gym's own, in
// groups; each has a colour and one of 24 icons. Built-ins keep their name and group; a gym tag can be removed.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { TAG_COLORS, TAG_ICONS, TAG_TYPES, TAG_TYPE_NAMES, type GymTagBody, type SetterTag, type TagType } from '@vekt/shared';
import { RemixIcon } from '../design/remixIcons';
import { SetterError, call, useSetterGym } from './api';
import { Btn, caption, input, rowLight, rows, select } from './fields';
import { Note, SetterShell } from './SetterShell';
import { Sheet } from './Sheet';
import { useGymTags } from './apiTags';
import { TAG_COLOR_NAMES, TAG_ICON_NAMES, TagBadge, TagIconSvg } from './TagBadge';
import { groupTags } from './tags';

const problemOf = (e: unknown): string => {
  const code = e instanceof SetterError ? e.code : '';
  if (code === 'name_taken') return 'Another tag already has that name.';
  if (code === 'builtin_fixed') return 'A built-in tag keeps its name and group.';
  return 'Didn’t save.';
};

/** Why the gym didn't load: no access (403), or anything else, which is most often the connection. */
export const gymLoadLine = (e: unknown): string =>
  e instanceof SetterError && e.status === 403 ? 'You don’t have access to this gym.' : 'Couldn’t load this gym. Check your connection and try again.';

/** A tag write answers the gym's whole list: it goes straight into the cache, then the list is re-read without
 *  waiting, so a failed re-read never holds up the form. */
export function putTags(qc: QueryClient, slug: string, list: SetterTag[]): void {
  qc.setQueryData(['setter', 'tags', slug], list);
  void qc.invalidateQueries({ queryKey: ['setter', 'tags', slug] });
}

export function TagForm({ start, builtin = false, label, onSave, onCancel, remove }: { start: GymTagBody; builtin?: boolean; label: string; onSave: (b: GymTagBody) => Promise<void>; onCancel: () => void; remove?: ReactNode }) {
  const [d, setD] = useState(start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await onSave({ ...d, name: d.name.trim() });
    } catch (e) {
      setProblem(problemOf(e));
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <TagBadge tag={d} size="size-11" />
        <label className={`flex flex-1 flex-col gap-1.5 ${caption}`}>
          Name
          <input className={input} maxLength={30} value={d.name} disabled={builtin} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
      </div>
      <label className={`flex flex-col gap-1.5 ${caption}`}>
        Group
        <select className={select} value={d.type} disabled={builtin} onChange={(e) => setD({ ...d, type: e.target.value as TagType })}>
          {TAG_TYPES.map((t) => (
            <option key={t} value={t}>{TAG_TYPE_NAMES[t]}</option>
          ))}
        </select>
      </label>
      {builtin && <p className="-mt-2 text-[13px] text-fg-muted">Built in: the name and group stay as they are. Climbers’ profiles read these.</p>}
      <fieldset className="flex flex-col gap-2">
        <legend className={`pb-1.5 ${caption}`}>Colour</legend>
        <div className="flex flex-wrap items-center gap-2">
          {TAG_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={TAG_COLOR_NAMES[c]}
              aria-pressed={d.color === c}
              onClick={() => setD({ ...d, color: c })}
              className="size-11 cursor-pointer rounded-full p-1 ring-2 ring-transparent ring-inset aria-pressed:ring-[#F2F2F3]"
            >
              <span className="block size-full rounded-full" style={{ backgroundColor: c }} />
            </button>
          ))}
          <input aria-label="Any colour" type="color" className="h-11 w-12 cursor-pointer rounded-[12px] bg-white/[0.06] p-1 ring-1 ring-white/[0.1] ring-inset" value={d.color} onChange={(e) => setD({ ...d, color: e.target.value })} />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className={`pb-1.5 ${caption}`}>Icon</legend>
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-8 lg:grid-cols-12">
          {TAG_ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              aria-label={TAG_ICON_NAMES[icon]}
              aria-pressed={d.icon === icon}
              onClick={() => setD({ ...d, icon })}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-[12px] text-fg-muted aria-pressed:bg-[#F2F2F3] aria-pressed:text-[#121214]"
            >
              <TagIconSvg icon={icon} className="size-6" />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={onCancel}>Cancel</Btn>
        <Btn kind="fill" className="flex-1" disabled={busy || !d.name.trim()} onClick={() => void save()}>
          {label}
        </Btn>
        {problem && <span className="basis-full text-[13px] text-ink-vermilion-text" role="alert">{problem}</span>}
      </div>
      {remove && <div className="flex flex-wrap pt-2">{remove}</div>}
    </div>
  );
}

/** Remove a gym tag, asking in place first. */
function RemoveTag({ slug, tag, onDone }: { slug: string; tag: SetterTag; onDone: (list: SetterTag[]) => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!asking)
    return (
      <Btn kind="danger" aria-label={`Remove ${tag.name}`} onClick={() => setAsking(true)}>
        Remove
      </Btn>
    );
  return (
    <div className="flex basis-full flex-col gap-2" role="group" aria-label={`Remove ${tag.name}`}>
      <p className="text-[15px]">Remove {tag.name}? It leaves the tag pickers. Climbs that have it keep it.</p>
      <div className="flex gap-2">
        <Btn
          kind="danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setFailed(false);
            try {
              onDone(await call<SetterTag[]>('DELETE', `/gyms/${slug}/tags/${tag.id}`));
            } catch {
              setFailed(true);
              setBusy(false);
            }
          }}
        >
          Remove {tag.name}
        </Btn>
        <Btn disabled={busy} onClick={() => setAsking(false)}>
          Keep it
        </Btn>
      </div>
      {failed && <p className="text-[13px] text-ink-vermilion-text" role="alert">Didn’t remove.</p>}
    </div>
  );
}

export function TagsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const tags = useGymTags(slug);
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const title = 'Tags';

  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data)
    return (
      <SetterShell title={title}>
        <Note>{gymLoadLine(gym.error)}</Note>
        {!(gym.error instanceof SetterError && gym.error.status === 403) && (
          <div className="px-4 lg:px-8">
            <Btn disabled={gym.isFetching} onClick={() => void gym.refetch()}>
              Retry
            </Btn>
          </div>
        )}
      </SetterShell>
    );
  const g = gym.data;
  const admin = g.role === 'admin';
  const shell = { slug: g.slug, name: g.name, role: g.role };
  const saved = (list: SetterTag[]) => putTags(qc, slug, list);
  const edited = editing ? tags.data?.find((t) => t.id === editing) : undefined;

  return (
    <SetterShell
      gym={shell}
      title={title}
      action={
        admin && !adding && (
          <Btn kind="fill" className="px-4" onClick={() => { setAdding(true); setEditing(null); }}>
            <RemixIcon name="add" className="size-5" />
            Add
          </Btn>
        )
      }
    >
      <div className="mx-auto max-w-2xl">
        {!admin && <p className="px-4 pt-3 text-[15px] text-fg-muted lg:px-8">Only a head setter can change these.</p>}
        {adding && (
          <Sheet label="New tag" onClose={() => setAdding(false)}>
            <h2 className="type-title">New tag</h2>
            <TagForm
              label="Add tag"
              start={{ name: '', type: 'custom', color: TAG_COLORS[0], icon: 'certificate' }}
              onCancel={() => setAdding(false)}
              onSave={async (b) => {
                saved(await call<SetterTag[]>('POST', `/gyms/${slug}/tags`, b));
                setAdding(false);
              }}
            />
          </Sheet>
        )}
        {tags.isPending && <Note>Loading…</Note>}
        {tags.isError && <Note>The tags didn’t load.</Note>}
        {groupTags(tags.data ?? []).map((group) => (
          <section key={group.type} className="px-4 pt-5 lg:px-8" aria-labelledby={`tag-group-${group.type}`}>
            <h2 id={`tag-group-${group.type}`} className={`px-1 pb-2 ${caption}`}>{group.title}</h2>
            <ul className={rows}>
              {group.tags.map((t) => {
                const face = (
                  <>
                    <TagBadge tag={t} />
                    <span className="min-w-0 flex-1 truncate text-[16px]">{t.name}</span>
                    {t.builtin && <span className="text-[13px] text-fg-muted">Built in</span>}
                  </>
                );
                return (
                  <li key={t.id}>
                    {admin ? (
                      <button type="button" aria-label={`Edit ${t.name}`} onClick={() => { setEditing(t.id); setAdding(false); }} {...rowLight} className="vekt-glass-row flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left">
                        {face}
                        <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />
                      </button>
                    ) : (
                      <div className="flex min-h-14 items-center gap-3 px-4 py-2">{face}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <div className="h-8" />
      </div>
      {edited && (
        <Sheet label={`Edit ${edited.name}`} onClose={() => setEditing(null)}>
          <h2 className="type-title">{edited.name}</h2>
          <TagForm
            key={edited.id}
            label="Save"
            builtin={edited.builtin}
            start={{ name: edited.name, type: edited.type, color: edited.color, icon: edited.icon }}
            onCancel={() => setEditing(null)}
            remove={!edited.builtin && <RemoveTag slug={slug} tag={edited} onDone={saved} />}
            onSave={async (b) => {
              saved(await call<SetterTag[]>('PUT', `/gyms/${slug}/tags/${edited.id}`, b));
              setEditing(null);
            }}
          />
        </Sheet>
      )}
    </SetterShell>
  );
}
