// Optional height and reach in whole centimetres. Only the climber sees them (K22).
import { BODY_LIMITS, type BodySize } from '@vekt/shared';
import { useState, type FormEvent } from 'react';
import { putBodySize, SAVE_ERROR } from '../feed/checklistApi';
import { ApiError, useRefreshMe } from '../session';

export const input =
  'h-12 w-full rounded-none border-0 border-b border-hair-strong bg-transparent px-0 text-[17px] text-fg outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';

export const HEIGHT_ERROR = 'Height is in centimetres, 100 to 250.';
export const REACH_ERROR = 'Reach is in centimetres, 100 to 280.';

/** A blank field is "not set" (null); digits only otherwise (up to three). Anything else is 'bad'. */
export function parseCm(raw: string): number | null | 'bad' {
  const s = raw.trim();
  if (s === '') return null;
  return /^\d{1,3}$/.test(s) ? Number(s) : 'bad';
}

const inRange = (v: number | null, r: { min: number; max: number }) => v === null || (v >= r.min && v <= r.max);

type Saved = { ok: true; body: BodySize } | { ok: false; field: 'height' | 'reach' | null; message: string };

/** Check both fields, then save. Nothing is sent when a field is refused. */
export async function saveBody(heightRaw: string, reachRaw: string, put: (b: BodySize) => Promise<BodySize> = putBodySize): Promise<Saved> {
  const h = parseCm(heightRaw);
  const r = parseCm(reachRaw);
  if (h === 'bad' || !inRange(h, BODY_LIMITS.height)) return { ok: false, field: 'height', message: HEIGHT_ERROR };
  if (r === 'bad' || !inRange(r, BODY_LIMITS.reach)) return { ok: false, field: 'reach', message: REACH_ERROR };
  try {
    return { ok: true, body: await put({ heightCm: h, reachCm: r }) };
  } catch (err) {
    if (err instanceof ApiError && err.status === 400 && err.field === 'heightCm') return { ok: false, field: 'height', message: HEIGHT_ERROR };
    if (err instanceof ApiError && err.status === 400 && err.field === 'reachCm') return { ok: false, field: 'reach', message: REACH_ERROR };
    return { ok: false, field: null, message: SAVE_ERROR };
  }
}

const show = (v: number | null) => (v === null ? '' : String(v));

export function BodySizeForm({ initial }: { initial: BodySize }) {
  const refresh = useRefreshMe();
  const [height, setHeight] = useState(show(initial.heightCm));
  const [reach, setReach] = useState(show(initial.reachCm));
  const [error, setError] = useState<{ field: 'height' | 'reach' | null; message: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveBody(height, reach);
      if (result.ok) {
        await refresh();
        setSaved(true);
      } else setError(result);
    } catch {
      setError({ field: null, message: SAVE_ERROR });
    } finally {
      setBusy(false);
    }
  }

  const field = (label: string, value: string, set: (v: string) => void, which: 'height' | 'reach', note?: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-[14px] text-fg-muted">{label}</span>
      <span className="flex items-center gap-2">
        <input
          className={input}
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          value={value}
          onChange={(e) => {
            set(e.target.value);
            setSaved(false);
          }}
          aria-invalid={error?.field === which}
        />
        <span className="text-[15px] text-fg-muted">cm</span>
      </span>
      {note && <span className="text-[13px] text-fg-muted">{note}</span>}
    </label>
  );

  return (
    <form onSubmit={submit} aria-label="Height and reach" className="flex max-w-[420px] flex-col gap-2">
      {field('Height', height, setHeight, 'height')}
      {field('Reach (arm span)', reach, setReach, 'reach', 'Fingertip to fingertip, arms out wide.')}
      <p className="text-[13px] text-fg-muted">Optional. Only you can see these. 5 ft 10 in is 178 cm.</p>
      <p role="alert" data-body-status className="min-h-5 text-[15px] font-medium">
        {error?.message ?? (saved ? 'Saved' : '')}
      </p>
      <button type="submit" disabled={busy} className="vekt-cta self-start text-[15px]">
        Save
      </button>
    </form>
  );
}
