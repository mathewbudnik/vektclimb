// The Comments tab: a compose box, then the rows newest first with Show more. Your own comment can be edited (shown `Edited`) and
// deleted; someone else's can be reported. Online only. No game, no ink.
import { COMMENT_MAX, type SprayComment } from '@vekt/shared';
import { AnimatePresence } from 'motion/react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { counterText } from '../climb/comments';
import { boxOf, GlassMenu, type Box } from '../design/GlassMenu';
import { RemixIcon } from '../design/remixIcons';
import { AvatarChip } from '../design/sheetKit';
import { Avatar, age, quiet } from '../feed/cards/parts';
import { pill } from '../design/pill';
import { FIELD } from '../lists/styles';
import { SpraySheet } from './SpraySheet';
import { ReportSheet } from '../safety/ReportSheet';
import { showMore, tryAgain } from './browseCopy';
import { FOCUS_RING } from './chipStyle';
import { GLASS_TAP, useSprayGlass } from './glass';
import { GlassConfirm } from '../design/confirm';
import { GlassReport } from './GlassReport';
import { FillButton, fieldInput, fieldLabel } from '../settings/rows';
import { rowsOf, type CommentPages } from './socialState';
import { cancel, commentError, deleteAsk, edit, edited, save } from './socialCopy';
import { useCommentActions, useSprayComments } from './useSocial';

const BTN = `${pill} px-4 ${FOCUS_RING}`;
const LINK = `vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4 disabled:opacity-60 ${FOCUS_RING}`;
/** Map-first: the climb sheet's comment rows (climbsheet/pages.tsx CommentRow) in its grouped card. */
const GROUP = 'mx-4 mt-1 overflow-hidden rounded-[14px] bg-white/[0.06] [&>*+*]:border-t [&>*+*]:border-white/[0.08]';
const MUTED = 'shrink-0 text-[13px] text-fg-muted';

type Actions = ReturnType<typeof useCommentActions>;

/** The id a new comment goes with: the same as the last failed try when the words are the same (a post whose answer was lost isn't stored
 *  twice), a new one when they changed (the server refuses one id with two bodies). */
export function sendAs(tried: { id: string; body: string } | null, body: string, mint: () => string = () => crypto.randomUUID()) {
  return tried?.body === body ? tried : { id: mint(), body };
}

function Composer({ actions }: { actions: Actions }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The last try that failed, kept so the same words go again with the same id; cleared after each success.
  const tried = useRef<{ id: string; body: string } | null>(null);
  const id = useId();
  const body = text.trim();
  const counter = counterText(text.length);
  const glass = useSprayGlass();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body || busy) return;
    setBusy(true);
    setError('');
    try {
      const sent = (tried.current = sendAs(tried.current, body));
      await actions.post(body, sent.id);
      tried.current = null;
      setText('');
    } catch (err) {
      setError(commentError(err)); // the text stays in the box
    } finally {
      setBusy(false);
    }
  }
  if (glass)
    // Map-first: the kit's field and its one filled action.
    return (
      <form data-spray-comment-composer onSubmit={(e) => void submit(e)} className="flex flex-col gap-2 px-4 pb-4">
        <label htmlFor={id} className={`${fieldLabel} px-1`}>Add a comment</label>
        <textarea id={id} rows={2} value={text} maxLength={COMMENT_MAX} onChange={(e) => { setText(e.target.value); setError(''); }} className={`${fieldInput} h-auto resize-none py-3 leading-[1.4]`} />
        {error && <p role="alert" className="px-1 text-[13px]">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          {counter && <span className={`${quiet} tabular-nums`}>{counter}</span>}
          <FillButton type="submit" name="post-comment" disabled={!body || busy}>Post</FillButton>
        </div>
      </form>
    );
  return (
    <form data-spray-comment-composer onSubmit={(e) => void submit(e)} className="flex flex-col gap-1.5 px-4 pb-3">
      <label htmlFor={id} className={quiet}>Add a comment</label>
      <textarea id={id} rows={2} value={text} maxLength={COMMENT_MAX} onChange={(e) => { setText(e.target.value); setError(''); }} className={`${FIELD} h-auto resize-none py-2.5 leading-[1.4] ${FOCUS_RING}`} />
      {error && <p role="alert" className="text-[13px]">{error}</p>}
      <div className="flex items-center justify-end gap-3">
        {counter && <span className={`${quiet} tabular-nums`}>{counter}</span>}
        <button type="submit" disabled={!body || busy} className={`${BTN} bg-fg text-bg`}>Post</button>
      </div>
    </form>
  );
}

function EditForm({ c, actions, onDone }: { c: SprayComment; actions: Actions; onDone: () => void }) {
  const [text, setText] = useState(c.body);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const body = text.trim();
  const glass = useSprayGlass();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body || busy) return;
    if (body === c.body) return onDone();
    setBusy(true);
    setError('');
    try {
      await actions.edit(c.id, body);
      onDone();
    } catch (err) {
      setError(commentError(err));
      setBusy(false);
    }
  }
  return (
    <form data-spray-comment-edit onSubmit={(e) => void submit(e)} className="flex flex-col gap-1.5 pb-2">
      <textarea aria-label="Edit your comment" autoFocus rows={2} value={text} maxLength={COMMENT_MAX} onChange={(e) => setText(e.target.value)} className={glass ? `${fieldInput} h-auto resize-none py-3 leading-[1.4]` : `${FIELD} h-auto resize-none py-2.5 leading-[1.4] ${FOCUS_RING}`} />
      {error && <p role="alert" className="text-[13px]">{error}</p>}
      {glass ? (
        <div className="grid grid-cols-2 gap-2 pt-1">
          <FillButton type="submit" name="save-comment" disabled={!body || busy}>{save}</FillButton>
          <FillButton plain name="cancel-comment" disabled={busy} onTap={onDone}>{cancel}</FillButton>
        </div>
      ) : (
      <div className="flex gap-2">
        <button type="submit" disabled={!body || busy} className={`${BTN} bg-fg text-bg`}>{save}</button>
        <button type="button" disabled={busy} onClick={onDone} className={BTN}>{cancel}</button>
      </div>
      )}
    </form>
  );
}

type Ask = { kind: 'delete' | 'report'; c: SprayComment };

export function SprayComments({ problemId, canPost }: { problemId: string; canPost: boolean }) {
  const q = useSprayComments(problemId);
  const actions = useCommentActions(problemId);
  const [editing, setEditing] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const glass = useSprayGlass();
  const [menu, setMenu] = useState<{ c: SprayComment; from: Box } | null>(null);
  const rows = rowsOf(q.data as CommentPages | undefined);
  const now = Date.now();
  // Closing the edit form puts focus back on its Edit button; Show more puts it on the first new row.
  const opener = useRef<string | null>(null);
  useEffect(() => {
    if (editing === null && opener.current) {
      document.querySelector<HTMLElement>(`[data-edit-comment="${opener.current}"]`)?.focus();
      opener.current = null;
    }
  }, [editing]);
  const before = useRef<number | null>(null);
  const firstNew = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    if (before.current !== null && rows.length > before.current) firstNew.current?.focus();
    before.current = null;
  }, [rows.length]);
  const mark = before.current ?? rows.length;

  async function remove(c: SprayComment) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await actions.remove(c.id);
      setAsk(null);
    } catch (e) {
      setError(commentError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-spray-comments aria-label="Comments" className="flex flex-col">
      {canPost && <Composer actions={actions} />}
      {q.isPending ? (
        <p className={`${quiet} border-t border-hair px-4 py-3`} aria-busy="true">Loading</p>
      ) : q.isError ? (
        <div className="flex flex-col items-start border-t border-hair px-4 py-3">
          <p role="alert" className="text-[15px]">Couldn't load comments.</p>
          <button type="button" onClick={() => void q.refetch()} className={glass ? GLASS_TAP : LINK}>{tryAgain}</button>
        </div>
      ) : rows.length === 0 ? (
        <p className={`${quiet} border-t border-hair px-4 py-3`}>No comments yet.</p>
      ) : glass ? (
        // Map-first: each comment as the climb sheet has it, its Edit, Delete or Report behind ⋯ (data-edit-comment stays the
        // control focus goes back to after an edit).
        <ul className={GROUP}>
          {rows.map((c, i) => (
            <li key={c.id} ref={i === mark ? firstNew : undefined} tabIndex={-1} data-spray-comment={c.id} className={`flex gap-3 py-3 pr-1.5 pl-4 ${FOCUS_RING}`}>
              <AvatarChip name={c.author.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-1.5">
                  <span className="truncate text-[15px] font-semibold">{c.own ? 'You' : c.author.name}</span>
                  <span className={MUTED}>{age(c.at, now)}</span>
                  {c.editedAt !== null && <span className={MUTED}>{edited}</span>}
                </p>
                {editing === c.id ? <EditForm c={c} actions={actions} onDone={() => setEditing(null)} /> : <p className="mt-0.5 text-[15px] leading-[1.4] break-words whitespace-pre-line">{c.body}</p>}
              </div>
              {editing !== c.id && (
                <button
                  type="button"
                  aria-label={c.own ? 'More for your comment' : `More for ${c.author.name}'s comment`}
                  aria-haspopup="menu"
                  data-comment-menu={c.id}
                  {...(c.own ? { 'data-edit-comment': c.id } : {})}
                  onClick={(e) => setMenu({ c, from: boxOf(e.currentTarget) })}
                  className={`-mt-2 grid size-11 shrink-0 cursor-pointer place-items-center text-fg-muted ${FOCUS_RING}`}
                >
                  <RemixIcon className="size-5" name="dotsThree" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col">
          {rows.map((c, i) => (
            <li key={c.id} ref={i === mark ? firstNew : undefined} tabIndex={-1} data-spray-comment={c.id} className={`flex flex-col border-t border-hair px-4 py-3 ${FOCUS_RING}`}>
              <p className="flex items-baseline gap-1.5">
                <span className="truncate text-[15px] font-semibold">{c.own ? 'You' : c.author.name}</span>
                <span className={`${quiet} shrink-0`}>{age(c.at, now)}</span>
                {c.editedAt !== null && <span className={`${quiet} shrink-0`}>{edited}</span>}
              </p>
              {editing === c.id ? (
                <EditForm c={c} actions={actions} onDone={() => setEditing(null)} />
              ) : (
                <>
                  <p className="mt-0.5 text-[15px] leading-[1.4] break-words whitespace-pre-line">{c.body}</p>
                  <div className="-mx-2 flex">
                    {c.own ? (
                      <>
                        <button type="button" data-edit-comment={c.id} onClick={() => { opener.current = c.id; setEditing(c.id); }} className={LINK}>{edit}</button>
                        <button type="button" onClick={() => setAsk({ kind: 'delete', c })} className={LINK}>Delete</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setAsk({ kind: 'report', c })} className={LINK}>Report</button>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {q.hasNextPage && (
        <div className="px-2">
          <button type="button" disabled={q.isFetchingNextPage} onClick={() => { before.current = rows.length; void q.fetchNextPage(); }} className={glass ? GLASS_TAP : LINK}>{showMore}</button>
        </div>
      )}
      <AnimatePresence>
        {menu && (
          <GlassMenu
            from={menu.from}
            label={menu.c.own ? 'Your comment' : `${menu.c.author.name}'s comment`}
            groups={[menu.c.own ? [{ id: 'edit', label: edit, icon: 'edit' }, { id: 'delete', label: 'Delete', icon: 'deleteBin' }] : [{ id: 'report', label: 'Report', icon: 'flag' }]]}
            align="right"
            onPick={(id) => {
              const { c } = menu;
              setMenu(null);
              if (id === 'edit') {
                opener.current = c.id;
                setEditing(c.id);
              } else setAsk({ kind: id === 'delete' ? 'delete' : 'report', c });
            }}
            onClose={() => setMenu(null)}
            dataAttr={{ 'data-comment-actions': menu.c.id }}
          />
        )}
      </AnimatePresence>
      {ask?.kind === 'delete' && (
        <SpraySheet title={deleteAsk} onClose={() => setAsk(null)}>
          <div role="group" aria-label={deleteAsk} className="flex flex-col gap-3 pb-3">
            <p className="text-[13px] text-fg-muted">This can't be undone.</p>
            {error && <p role="alert" className="text-[15px]">{error}</p>}
            {glass ? (
              // Map-first: the kit's two answers, Delete in red.
              <GlassConfirm yes="Delete" no={cancel} yesLabel="Delete comment" busy={busy} onYes={() => void remove(ask.c)} onNo={() => setAsk(null)} />
            ) : (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => void remove(ask.c)} className={`${BTN} bg-fg text-bg`}>Delete</button>
              <button type="button" disabled={busy} onClick={() => setAsk(null)} className={BTN}>{cancel}</button>
            </div>
            )}
          </div>
        </SpraySheet>
      )}
      {ask?.kind === 'report' && (
        <SpraySheet detent="full" title="Report comment" onClose={() => setAsk(null)}>
          {glass ? (
            // The form brings the kit's own margins: out of the modal's padding, it lines up as on the problem sheet.
            <div className="-mx-4">
              <GlassReport target={{ type: 'spray_comment', id: ask.c.id }} onDone={() => setAsk(null)} onSent={actions.refresh} />
            </div>
          ) : (
          <ReportSheet target={{ type: 'spray_comment', id: ask.c.id }} onDone={() => setAsk(null)} onSent={actions.refresh} />
          )}
        </SpraySheet>
      )}
    </section>
  );
}
