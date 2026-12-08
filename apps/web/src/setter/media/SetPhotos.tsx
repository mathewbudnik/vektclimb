// "Photo of the set" in the wall screen's set header: photos of the finished wall, for the set shown (current, planned or
// past). Any staff can add or delete one in a gym run by VEKT.
import { useState } from 'react';
import { SETTER_SET_MAX_PHOTOS, type SetterMediaItem, type SetterRole, type SetterSet, type SetterWall } from '@vekt/shared';
import { pill } from '../../design/pill';
import { useSetterGym } from '../api';
import { deleteMedia, mediaErrorLine, uploadMedia, useMediaEnabled, useRefreshMedia, useSetMedia } from '../apiMedia';
import { Thumb } from './Thumb';
import { downscalePhoto } from './downscale';

type Props = { slug: string; wall: SetterWall; set: SetterSet | null; role: SetterRole };

export function SetPhotos({ slug, set }: Props) {
  const on = useMediaEnabled();
  const gym = useSetterGym(slug);
  const media = useSetMedia(set?.id, on);
  const refresh = useRefreshMedia();
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  if (!on || !set) return null;

  const photos = (media.data ?? []).filter((i) => i.kind === 'set_photo');
  const editable = gym.data?.runByVekt === true;
  if (photos.length === 0 && !editable) return null;

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    setLine(null);
    try {
      await job();
    } catch (e) {
      setLine(mediaErrorLine(e));
    }
    refresh({ setId: set.id });
    setBusy(false);
  };
  const add = (file: File | undefined) =>
    file &&
    void run(async () => {
      const { blob, width, height } = await downscalePhoto(file);
      await uploadMedia({ setId: set.id, kind: 'set' }, blob, { width, height });
    });
  const remove = (p: SetterMediaItem) => {
    setConfirming(null);
    void run(() => deleteMedia(p.id));
  };

  return (
    <section className="flex flex-col gap-2 px-4 pb-3 lg:px-0" aria-label="Photo of the set">
      <h3 className="text-[15px] font-semibold">Photo of the set</h3>
      {photos.length > 0 && (
        <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          {photos.map((p, i) => (
            <li key={p.id} className="flex shrink-0 flex-col items-start gap-1">
              <Thumb item={p} label={`Photo ${i + 1} of the set`} className="h-28 w-40" />
              {editable &&
                (confirming === p.id ? (
                  <span className="flex gap-2">
                    <button type="button" className={`${pill} text-ink-vermilion-text`} onClick={() => remove(p)}>Delete photo</button>
                    <button type="button" className={pill} onClick={() => setConfirming(null)}>Keep</button>
                  </span>
                ) : (
                  <button type="button" className="min-h-11 text-[13px] font-semibold text-fg-muted underline decoration-hair-strong underline-offset-4" onClick={() => setConfirming(p.id)}>
                    Delete
                  </button>
                ))}
            </li>
          ))}
        </ul>
      )}
      {editable && photos.length < SETTER_SET_MAX_PHOTOS && (
        <label className={`${pill} cursor-pointer self-start ${busy ? 'pointer-events-none opacity-40' : ''}`}>
          <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { add(e.target.files?.[0]); e.target.value = ''; }} />
          {busy ? 'Uploading photo…' : photos.length ? 'Add another photo' : 'Add a photo of the set'}
        </label>
      )}
      {line && <p className="text-[15px] text-ink-vermilion-text" role="alert">{line}</p>}
    </section>
  );
}
