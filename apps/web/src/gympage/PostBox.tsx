// The staff post box at the top of the gym page. Plain text, 500 characters; a failed post keeps the typed text.
import { GYM_POST_MAX } from '@vekt/shared';
import { useRef, useState, type FormEvent } from 'react';
import { pill } from '../design/pill';
import { FIELD, MUTED } from '../lists/styles';
import { postError } from './copy';
import { usePostActions } from './useGymPage';

/** Runs the post. Returns the error line to show, or null when it went through. */
export async function submitPost(post: (body: string) => Promise<void>, body: string): Promise<string | null> {
  try {
    await post(body);
    return null;
  } catch (e) {
    return postError(e);
  }
}

export function PostBox({ slug, gymName, initialText = '', initialError = '' }: { slug: string; gymName: string; initialText?: string; initialError?: string }) {
  const actions = usePostActions(slug);
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (busy || !body) return;
    field.current?.focus();
    setBusy(true);
    setError('');
    const failed = await submitPost(actions.post, body);
    setBusy(false);
    field.current?.focus();
    if (failed) return setError(failed);
    setText('');
  }

  return (
    <form data-post-box onSubmit={(e) => void send(e)} className="flex flex-col gap-1.5 px-4 pt-5 pb-4">
      <label htmlFor="gym-post" className="text-[15px] font-semibold">Post to {gymName}</label>
      <textarea
        id="gym-post"
        ref={field}
        value={text}
        rows={4}
        maxLength={GYM_POST_MAX}
        onChange={(e) => setText(e.target.value)}
        className={`${FIELD} h-auto py-2.5`}
      />
      <p aria-live="polite" className={`${MUTED} tabular-nums`}>{text.length}/{GYM_POST_MAX}</p>
      <p className={MUTED}>Climbers at {gymName} see this on the gym page. Posts can't be edited: delete one and post again to fix it.</p>
      {error && <p role="alert" className="text-[15px]">{error}</p>}
      <div>
        <button type="submit" disabled={busy || !text.trim()} className={`${pill} disabled:opacity-40`}>Post</button>
      </div>
    </form>
  );
}
