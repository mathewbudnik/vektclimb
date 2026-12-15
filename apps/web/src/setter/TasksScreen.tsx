// /setter/$gym/tasks: the crew's one list of jobs (strip, wash holds, inspect, other). Anyone on the crew can add,
// assign, edit and tick a task. Tasks with a day are listed by that day, the date shown plainly.
import { useQueryClient } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useState } from 'react';
import type { SetterGym, SetterTask, SetterTasks, TaskBody, TaskKind } from '@vekt/shared';
import { KEYS, SetterError, TASK_KINDS, call, myStaffId, useRefreshSetter, useSetterDue, useSetterGym, useSetterMe, useTasks, wallLabel } from './api';
import { taskDayText, taskOrder } from './calendar';
import { RemixIcon } from '../design/remixIcons';
import { Btn, CheckCircle, Choice, caption, chipTall, Field, input, rowLight, rows, sectionTitle, select } from './fields';
import { Note, SetterShell } from './SetterShell';
import { Sheet } from './Sheet';

const kindName = (kind: TaskKind) => TASK_KINDS.find((k) => k.kind === kind)!.label;

type Draft = { kind: TaskKind; title: string; wallId: string; dueDay: string; assignee: string };
const emptyDraft: Draft = { kind: 'strip', title: '', wallId: '', dueDay: '', assignee: '' };
const draftOf = (t: SetterTask): Draft => ({ kind: t.kind, title: t.title, wallId: t.wallId ?? '', dueDay: t.dueDay ?? '', assignee: t.assignee ?? '' });
const bodyOf = (d: Draft): TaskBody => ({ kind: d.kind, title: d.title.trim(), wallId: d.wallId || null, dueDay: d.dueDay || null, assignee: d.assignee || null });

function TaskFields({ g, draft, set }: { g: SetterGym; draft: Draft; set: (d: Draft) => void }) {
  return (
    <>
      <Choice label="Kind" value={draft.kind} options={TASK_KINDS.map((k) => ({ value: k.kind, label: k.label }))} onChange={(v) => set({ ...draft, kind: v as TaskKind })} />
      <Field label="Task">
        <input className={input} value={draft.title} maxLength={80} placeholder="Strip the old purple set" onChange={(e) => set({ ...draft, title: e.target.value })} />
      </Field>
      <Field label="Wall">
        <select className={select} value={draft.wallId} onChange={(e) => set({ ...draft, wallId: e.target.value })}>
          <option value="">Any wall</option>
          {g.walls.map((w) => (
            <option key={w.id} value={w.id}>
              {wallLabel(g.slug, w.name)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Day">
        <input className={input} type="date" value={draft.dueDay} onChange={(e) => set({ ...draft, dueDay: e.target.value })} />
      </Field>
      <Choice label="Who" value={draft.assignee} options={[{ value: '', label: 'Anyone' }, ...g.staff.map((s) => ({ value: s.id, label: s.name }))]} onChange={(v) => set({ ...draft, assignee: v })} />
    </>
  );
}

function AddTask({ g }: { g: SetterGym }) {
  const refresh = useRefreshSetter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      await call('POST', `/gyms/${g.slug}/tasks`, bodyOf(draft));
      setDraft(emptyDraft);
      setOpen(false);
      await refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  if (!open) {
    return (
      <div className="mx-4 mt-4 lg:mx-8">
        <Btn kind="fill" aria-expanded={false} onClick={() => setOpen(true)}>
          <RemixIcon name="add" className="size-5" />
          Add a task
        </Btn>
      </div>
    );
  }
  return (
    <form onSubmit={add} aria-label="Add a task" className="mx-4 mt-5 flex flex-col gap-4 lg:mx-8 lg:max-w-[720px]">
      <h2 className={sectionTitle}>Add a task</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <TaskFields g={g} draft={draft} set={setDraft} />
      </div>
      {failed && <p className="text-[15px] text-ink-vermilion-text" role="alert">That didn’t save. Try again.</p>}
      <div className="flex gap-2">
        <Btn kind="fill" type="submit" className="flex-1 sm:flex-none" disabled={busy || draft.title.trim() === ''}>
          Add task
        </Btn>
        <Btn onClick={() => setOpen(false)}>Cancel</Btn>
      </div>
    </form>
  );
}

function EditSheet({ g, task, mine, onClose }: { g: SetterGym; task: SetterTask; mine: boolean; onClose: () => void }) {
  const refresh = useRefreshSetter();
  const [draft, setDraft] = useState(draftOf(task));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canDelete = task.doneAt == null && (mine || g.role === 'admin');
  const run = async (fn: () => Promise<unknown>, failure: (e: unknown) => string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
      onClose();
    } catch (e) {
      setError(failure(e));
      setBusy(false);
    }
  };
  return (
    <Sheet label="Edit task" onClose={onClose}>
      <h2 className="type-title">Edit task</h2>
      <TaskFields g={g} draft={draft} set={setDraft} />
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {canDelete && (
          <Btn
            kind="danger"
            className="mr-auto"
            disabled={busy}
            onClick={() => run(() => call('DELETE', `/tasks/${task.id}`), (e) => (e instanceof SetterError && e.code === 'done' ? 'Someone ticked it off already.' : 'That didn’t delete. Try again.'))}
          >
            Delete
          </Btn>
        )}
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="fill" disabled={busy || draft.title.trim() === ''} onClick={() => run(() => call('PUT', `/tasks/${task.id}`, bodyOf(draft)), () => 'That didn’t save. Try again.')}>
          Save
        </Btn>
      </div>
    </Sheet>
  );
}

type RowProps = { task: SetterTask; today: string; pending: boolean; nameOf: (id: string | null) => string | null; onTick: () => void; onEdit: () => void };

function TaskRow({ task, today, pending, nameOf, onTick, onEdit }: RowProps) {
  const done = task.doneAt != null;
  const who = nameOf(task.assignee);
  const meta = [kindName(task.kind), task.wallName, who].filter(Boolean).join(' · ');
  return (
    <li className="flex items-center pr-4">
      <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? 'Untick' : 'Tick off'} ${task.title}`} onClick={onTick} disabled={pending} className="grid size-12 shrink-0 cursor-pointer place-items-center pl-1 disabled:opacity-40">
        <CheckCircle on={done} />
      </button>
      <button type="button" onClick={onEdit} {...rowLight} className="vekt-glass-row flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col justify-center py-2 text-left">
        <span className={`truncate text-[16px] ${done ? 'text-fg-muted line-through' : ''}`}>{task.title}</span>
        <span className="truncate text-[13px] text-fg-muted">{done ? `${meta} · ticked by ${nameOf(task.doneBy) ?? 'someone'}` : meta}</span>
      </button>
      {!done && <span className="shrink-0 pl-3 text-[13px] text-fg-muted tabular-nums">{taskDayText(task.dueDay, today)}</span>}
    </li>
  );
}

function Group({ title, tasks, ...row }: { title: string; tasks: SetterTask[] } & Omit<RowProps, 'task' | 'pending' | 'onTick' | 'onEdit'> & { pendingIds: Set<string>; tick: (t: SetterTask) => void; edit: (t: SetterTask) => void }) {
  if (tasks.length === 0) return null;
  return (
    <section aria-label={title} className="px-4 pt-5 lg:px-8">
      <h2 className={`px-1 pb-2 ${caption}`}>{title}</h2>
      <ul className={rows}>
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} today={row.today} pending={row.pendingIds.has(t.id)} nameOf={row.nameOf} onTick={() => row.tick(t)} onEdit={() => row.edit(t)} />
        ))}
      </ul>
    </section>
  );
}

type Filter = 'all' | 'mine' | TaskKind;

function TasksBody({ g, today, data, myId }: { g: SetterGym; today: string; data: SetterTasks; myId: string | undefined }) {
  const qc = useQueryClient();
  const refresh = useRefreshSetter();
  const [filter, setFilter] = useState<Filter>('all');
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<SetterTask | null>(null);
  const [failed, setFailed] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const key = KEYS.tasks(g.slug, false);
  const staffName = new Map(g.staff.map((s) => [s.id, s.name]));
  const nameOf = (id: string | null) => (id ? (staffName.get(id) ?? data.names[id] ?? null) : null);

  // A tick shows at once; a failure puts back only that task's fields, so overlapping ticks don't undo each other.
  const tick = async (t: SetterTask) => {
    if (pendingIds.has(t.id)) return;
    const done = t.doneAt == null;
    const patch = (fields: Pick<SetterTask, 'doneAt' | 'doneBy'>) =>
      qc.setQueryData<SetterTasks>(key, (old) => old && { ...old, tasks: taskOrder(old.tasks.map((x) => (x.id === t.id ? { ...x, ...fields } : x))) });
    await qc.cancelQueries({ queryKey: key });
    setPendingIds((s) => new Set(s).add(t.id));
    setFailed(false);
    patch({ doneAt: done ? Date.now() : null, doneBy: done ? (myId ?? null) : null });
    let landed = true;
    try {
      await call('POST', `/tasks/${t.id}/${done ? 'done' : 'undone'}`, {});
    } catch {
      landed = false;
      patch({ doneAt: t.doneAt, doneBy: t.doneBy });
      setFailed(true);
    }
    setPendingIds((s) => {
      const next = new Set(s);
      next.delete(t.id);
      return next;
    });
    if (landed) await refresh();
  };

  const shown = data.tasks.filter((t) => (filter === 'all' ? true : filter === 'mine' ? t.assignee === myId : t.kind === filter));
  const open = shown.filter((t) => t.doneAt == null);
  const done = shown.filter((t) => t.doneAt != null);
  const dated = open.filter((t) => t.dueDay != null);
  const undated = open.filter((t) => t.dueDay == null);
  const row = { today, nameOf, pendingIds, tick: (t: SetterTask) => void tick(t), edit: setEditing };
  const chips: { id: Filter; label: string }[] = [{ id: 'all', label: 'All' }, ...(myId ? [{ id: 'mine' as Filter, label: 'Mine' }] : []), ...TASK_KINDS.map((k) => ({ id: k.kind as Filter, label: k.label }))];

  return (
    <>
      <AddTask g={g} />
      <div className="flex gap-2 overflow-x-auto px-4 py-1 pt-4 lg:px-8" role="group" aria-label="Filter tasks">
        {chips.map((c) => (
          <button key={c.id} type="button" className={`${chipTall} min-w-11 shrink-0`} aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      {failed && <p className="px-4 pt-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">That didn’t go through. The list is back as it was.</p>}
      {open.length === 0 && done.length === 0 && <Note>{filter === 'all' ? 'No tasks yet. Add the first one above.' : 'No tasks match this filter.'}</Note>}
      {open.length === 0 && done.length > 0 && <Note>Nothing open.</Note>}
      <div className="lg:max-w-[720px]">
        <Group title="By day" tasks={dated} {...row} />
        <Group title="No date" tasks={undated} {...row} />
        {done.length > 0 && (
          <section aria-label="Done" className="px-4 pt-3 pb-8 lg:px-8">
            <button type="button" className={`flex min-h-11 w-full cursor-pointer items-center gap-1 px-1 text-left ${caption}`} aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
              Done ({done.length})
              <RemixIcon name="arrowRightS" className={`size-[18px] transition-transform duration-200 ${showDone ? 'rotate-90' : ''}`} />
              <span className="ml-auto font-normal">{showDone ? 'Hide' : 'Show'}</span>
            </button>
            {showDone && (
              <ul className={rows}>
                {done.map((t) => (
                  <TaskRow key={t.id} task={t} today={today} pending={pendingIds.has(t.id)} nameOf={nameOf} onTick={() => void tick(t)} onEdit={() => setEditing(t)} />
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      {editing && <EditSheet key={editing.id} g={g} task={editing} mine={editing.createdBy === myId} onClose={() => setEditing(null)} />}
    </>
  );
}

export function TasksScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  const me = useSetterMe();
  const tasks = useTasks(slug);
  const title = 'Tasks';
  if (gym.isPending || tasks.isPending || due.isPending || me.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!tasks.data || !due.data) return <SetterShell gym={shell} title={title}><Note>The tasks didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title={title}>
      <TasksBody g={g} today={due.data.today} data={tasks.data} myId={myStaffId(me.data?.email, g.staff)} />
    </SetterShell>
  );
}
