// The comment box under a thread: the shared field (design/field.ts) two lines tall, with Post under it on the right. The
// climb sheet and a session's comments both draw it, so the two match.
import { COMMENT_MAX } from '@vekt/shared';
import { useId, useState, type FormEvent } from 'react';
import { counterText, editedComposer } from '../climb/comments';
import { fieldInput } from '../design/field';
import { haptic } from '../design/haptics';
import { GlassTile } from '../design/sheetKit';

/**
 * `post` resolves true when the comment is in (false: nothing happened, keep the text) and throws on failure, which
 * `errorFor` turns into the line under the box; the text stays. `marker` is the form's data attribute, for tests.
 */
export function CommentComposer({ post, errorFor, marker }: { post: (body: string) => Promise<boolean>; errorFor: (err: unknown) => string; marker: 'data-climb-comment-composer' | 'data-comment-composer' }) {
  const [{ text, error }, setComposer] = useState({ text: '', error: '' });
  const [busy, setBusy] = useState(false);
  const body = text.trim();
  const counter = counterText(text.length);
  const id = useId();

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!body || busy) return;
    setBusy(true);
    setComposer((c) => ({ ...c, error: '' }));
    try {
      if (await post(body)) {
        setComposer({ text: '', error: '' });
        haptic('commit');
      }
    } catch (err) {
      setComposer((c) => ({ ...c, error: errorFor(err) })); // the text stays in the box
    } finally {
      setBusy(false);
    }
  }

  return (
    <form {...{ [marker]: '' }} onSubmit={(e) => void submit(e)} className="mx-4 mt-2 flex flex-col gap-2">
      <label htmlFor={id} className="sr-only">
        Add a comment
      </label>
      <textarea
        id={id}
        rows={2}
        value={text}
        maxLength={COMMENT_MAX}
        placeholder="Add a comment"
        onChange={(e) => setComposer((c) => editedComposer(c, e.target.value))}
        className={`${fieldInput} h-auto resize-none py-3 leading-[1.4]`}
      />
      {error && (
        <p role="alert" className="text-[13px]">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        {counter && <span className="text-[13px] text-fg-muted tabular-nums">{counter}</span>}
        <GlassTile name="post" label="Post comment" onTap={() => void submit()} className={`type-label h-10 rounded-full px-4 ${!body || busy ? 'opacity-40' : ''}`}>
          Post
        </GlassTile>
      </div>
    </form>
  );
}
