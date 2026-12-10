// The entry sheet's camera button. On a phone it opens the camera straight away; the photo shows as a thumbnail and
// uploads while the setter carries on. Done doesn't wait: the upload keeps going after the sheet closes.
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { SetterClimb } from '@vekt/shared';
import { pill } from '../../design/pill';
import { mediaErrorLine, refreshMedia, uploadMedia, useMediaEnabled } from '../apiMedia';
import { downscalePhoto } from './downscale';

type Props = { slug: string; climb: SetterClimb; readOnly: boolean };
type Shot = { preview: string; state: 'uploading' | 'done' | 'failed'; line?: string; file: File };

export function CameraButton({ climb, readOnly }: Props) {
  const on = useMediaEnabled();
  const qc = useQueryClient();
  const [shot, setShot] = useState<Shot | null>(null);
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);
  if (!on || readOnly) return null;

  const send = async (file: File, preview: string) => {
    setShot({ preview, state: 'uploading', file });
    try {
      const { blob, width, height } = await downscalePhoto(file);
      await uploadMedia({ climbId: climb.id, setId: climb.setId, kind: 'photo' }, blob, { width, height });
      refreshMedia(qc, { climbId: climb.id, setId: climb.setId });
      setShot((s) => (s?.preview === preview ? { ...s, state: 'done' } : s));
    } catch (e) {
      setShot((s) => (s?.preview === preview ? { ...s, state: 'failed', line: mediaErrorLine(e) } : s));
    }
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    const preview = URL.createObjectURL(file);
    previews.current.push(preview);
    void send(file, preview);
  };

  const status = shot?.state === 'uploading' ? 'Photo uploading' : shot?.state === 'done' ? 'Photo added' : shot?.state === 'failed' ? `Photo not added. ${shot.line} Tap to try again.` : '';
  return (
    <div className="flex shrink-0 items-center gap-2">
      {shot && (
        <button
          type="button"
          className={`relative size-11 shrink-0 overflow-hidden rounded-lg bg-tile ${shot.state === 'failed' ? 'ring-2 ring-ink-vermilion' : ''}`}
          aria-label={status}
          title={status}
          disabled={shot.state !== 'failed'}
          onClick={() => void send(shot.file, shot.preview)}
        >
          <img src={shot.preview} alt="" className={`size-full object-cover ${shot.state === 'uploading' ? 'opacity-50' : ''}`} />
          {shot.state === 'uploading' && <span aria-hidden="true" className="absolute inset-0 m-auto size-5 animate-spin rounded-full border-2 border-white border-t-transparent" />}
          {shot.state === 'failed' && <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-black/40 text-heading font-semibold text-white">!</span>}
        </button>
      )}
      <span role="status" className="sr-only">{status}</span>
      <label className={`${pill} cursor-pointer`}>
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        Photo
      </label>
    </div>
  );
}
