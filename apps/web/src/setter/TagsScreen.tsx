// /setter/$gym/tags: the gym's climb tags, like Plastic's Settings → Tags. The 18 built-ins plus the gym's own, in
// groups; each has a colour and one of 24 icons. Built-ins keep their name and group; a gym tag can be removed.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { TAG_COLORS, TAG_ICONS, TAG_TYPES, TAG_TYPE_NAMES, type GymTagBody, type SetterTag, type TagType } from '@vekt/shared';
import { pill } from '../design/pill';
import { SetterError, call, useSetterGym } from './api';
import { Note, SetterShell, primary } from './SetterShell';
import { useGymTags } from './apiTags';
import { TAG_COLOR_NAMES, TAG_ICON_NAMES, TagBadge, TagIconSvg } from './TagBadge';
import { groupTags } from './tags';

const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-2 text-[16px] outline-none focus:border-fg disabled:opacity-60';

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
        <label className="flex flex-1 flex-col gap-1 text-[13px] font-semibold text-fg-muted">
          Name
          <input className={input} maxLength={30} value={d.name} disabled={builtin} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-[13px] font-semibold text-fg-muted">
        Group
        <select className={input} value={d.type} disabled={builtin} onChange={(e) => setD({ ...d, type: e.target.value as TagType })}>
          {TAG_TYPES.map((t) => (
            <option key={t} value={t}>{TAG_TYPE_NAMES[t]}</option>
          ))}
        </select>
      </label>
      {builtin && <p className="-mt-2 text-[13px] text-fg-muted">Built in: the name and group stay as they are. Climbers’ profiles read these.</p>}
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1 text-[13px] font-semibold text-fg-muted">Colour</legend>
        <div className="flex flex-wrap items-center gap-2">
          {TAG_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={TAG_COLOR_NAMES[c]}
              aria-pressed={d.color === c}
              onClick={() => setD({ ...d, color: c })}
              className="size-11 rounded-full border-2 border-transparent p-1 aria-pressed:border-fg"
            >
              <span className="block size-full rounded-full" style={{ backgroundColor: c }} />
            </button>
          ))}
          <input aria-label="Any colour" type="color" className="h-11 w-12 rounded-lg border border-hair-strong bg-bg" value={d.color} onChange={(e) => setD({ ...d, color: e.target.value })} />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1 text-[13px] font-semibold text-fg-muted">Icon</legend>
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-8 lg:grid-cols-12">
          {TAG_ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              aria-label={TAG_ICON_NAMES[icon]}
              aria-pressed={d.icon === icon}
              onClick={() => setD({ ...d, icon })}
              className="flex min-h-11 items-center justify-center rounded-lg border border-transparent text-fg-muted aria-pressed:border-fg aria-pressed:bg-tile aria-pressed:text-fg"
            >
              <TagIconSvg icon={icon} className="size-6" />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <button type="button" className={`${primary} min-h-11 px-4`} disabled={busy || !d.name.trim()} onClick={() => void save()}>
          {label}
        </button>
        <button type="button" className="min-h-11 rounded-full px-3 text-[15px] font-semibold text-fg-muted" onClick={onCancel}>
          Cancel
        </button>
        {problem && <span className="text-[13px] text-ink-vermilion-text" role="alert">{problem}</span>}
      </div>
      {remove && <div className="flex flex-wrap border-t border-hair pt-4">{remove}</div>}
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
      <button type="button" className={pill} aria-label={`Remove ${tag.name}`} onClick={() => setAsking(true)}>
        Remove
      </button>
    );
  return (
    <div className="flex basis-full flex-col gap-2" role="group" aria-label={`Remove ${tag.name}`}>
      <p className="text-[15px]">Remove {tag.name}? It leaves the tag pickers. Climbs that have it keep it.</p>
      <div className="flex gap-2">
        <button
          type="button"
          className={`${pill} text-ink-vermilion-text`}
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
        </button>
        <button type="button" className={pill} disabled={busy} onClick={() => setAsking(false)}>
          Keep it
        </button>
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
            <button type="button" className={pill} disabled={gym.isFetching} onClick={() => void gym.refetch()}>
              Retry
            </button>
          </div>
        )}
      </SetterShell>
    );
  const g = gym.data;
  const admin = g.role === 'admin';
  const shell = { slug: g.slug, name: g.name, role: g.role };
  const saved = (list: SetterTag[]) => putTags(qc, slug, list);

  return (
    <SetterShell
      gym={shell}
      title={title}
      action={
        admin && !adding && (
          <button type="button" className={`${primary} px-4`} onClick={() => { setAdding(true); setEditing(null); }}>
            Add
          </button>
        )
      }
    >
      <div className="mx-auto max-w-2xl">
        {!admin && <p className="px-4 pt-3 text-[15px] text-fg-muted lg:px-8">Only a head setter can change these.</p>}
        {adding && (
          <section className="border-b border-hair bg-tile px-4 py-4 lg:px-8" aria-label="New tag">
            <h2 className="mb-3 text-[17px] font-semibold">New tag</h2>
            <TagForm
              label="Add tag"
              start={{ name: '', type: 'custom', color: TAG_COLORS[0], icon: 'certificate' }}
              onCancel={() => setAdding(false)}
              onSave={async (b) => {
                saved(await call<SetterTag[]>('POST', `/gyms/${slug}/tags`, b));
                setAdding(false);
              }}
            />
          </section>
        )}
        {tags.isPending && <Note>Loading…</Note>}
        {tags.isError && <Note>The tags didn’t load.</Note>}
        {groupTags(tags.data ?? []).map((group) => (
          <section key={group.type} className="px-4 pt-5 lg:px-8" aria-labelledby={`tag-group-${group.type}`}>
            <h2 id={`tag-group-${group.type}`} className="pb-2 text-[13px] font-semibold text-fg-muted">{group.title}</h2>
            <ul className="divide-y divide-hair rounded-xl border border-hair">
              {group.tags.map((t) => (
                <li key={t.id} className="px-4 py-3">
                  {editing === t.id ? (
                    <TagForm
                      label="Save"
                      builtin={t.builtin}
                      start={{ name: t.name, type: t.type, color: t.color, icon: t.icon }}
                      onCancel={() => setEditing(null)}
                      remove={!t.builtin && <RemoveTag slug={slug} tag={t} onDone={saved} />}
                      onSave={async (b) => {
                        saved(await call<SetterTag[]>('PUT', `/gyms/${slug}/tags/${t.id}`, b));
                        setEditing(null);
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <TagBadge tag={t} />
                      <span className="flex-1 text-[16px] font-semibold">{t.name}</span>
                      {t.builtin && <span className="text-[13px] text-fg-muted">Built in</span>}
                      {admin && (
                        <button type="button" className={pill} aria-label={`Edit ${t.name}`} onClick={() => { setEditing(t.id); setAdding(false); }}>
                          Edit
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <div className="h-8" />
      </div>
    </SetterShell>
  );
}
