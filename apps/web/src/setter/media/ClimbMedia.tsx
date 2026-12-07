// The climb editor's photos and video: add, open, delete, and one video that a new one replaces. Who may change them is
// the worker's call (round 1's edit rules); a refusal shows as a line here.
import { useState } from 'react';
import { SETTER_CLIMB_MAX_PHOTOS, SETTER_VIDEO_MAX_S, type SetterClimb, type SetterMediaItem } from '@vekt/shared';
import { pill } from '../../design/pill';
import { SetterError } from '../api';
import { deleteMedia, mediaErrorLine, uploadMedia, useClimbMedia, useMediaEnabled, useRefreshMedia } from '../apiMedia';
import { Thumb } from './Thumb';
import { clipContentType, readClip } from '../../beta/media';
import { downscalePhoto } from './downscale';

type Props = { slug: string; climb: SetterClimb; readOnly: boolean };

export function ClimbMedia({ climb, readOnly }: Props) {
  const on = useMediaEnabled();
  const media = useClimbMedia(climb.id, on);
  const refresh = useRefreshMedia();
  const [busy, setBusy] = useState<'photo' | 'video' | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  if (!on) return null;

  const items = media.data ?? [];
  const photos = items.filter((i) => i.kind === 'climb_photo');
  const video = items.find((i) => i.kind === 'climb_video');
  const ids = { climbId: climb.id, setId: climb.setId };

  const run = async (what: 'photo' | 'video', job: () => Promise<unknown>) => {
    setBusy(what);
    setLine(null);
    try {
      await job();
    } catch (e) {
      setLine(e instanceof SetterError && e.code === 'not_run_by_vekt' ? 'This gym’s climbs still come from Plastic, so photos can’t be added here yet.' : mediaErrorLine(e));
    }
    refresh(ids);
    setBusy(null);
  };

  const addPhoto = (file: File | undefined) =>
    file &&
    void run('photo', async () => {
      const { blob, width, height } = await downscalePhoto(file);
      await uploadMedia({ ...ids, kind: 'photo' }, blob, { width, height });
    });

  const addVideo = (file: File | undefined) =>
    file &&
    void run('video', async () => {
      // beta video's reader: a length (0 when the phone can't tell within 8 s) and the type, by name when the phone gives none
      const type = clipContentType(file);
      if (!type) throw new SetterError(415, 'unsupported_type');
      const { durationMs } = await readClip(file);
      if (durationMs === 0) throw new SetterError(415, 'unreadable');
      if (durationMs > (SETTER_VIDEO_MAX_S + 0.5) * 1000) throw new SetterError(413, 'too_long');
      await uploadMedia({ ...ids, kind: 'video' }, new Blob([file], { type }), { durationS: durationMs / 1000 });
    });

  const remove = (item: SetterMediaItem) => {
    setConfirming(null);
    void run(item.kind === 'climb_video' ? 'video' : 'photo', () => deleteMedia(item.id));
  };

  const del = (item: SetterMediaItem, what: string) =>
    confirming === item.id ? (
      <span className="flex gap-2">
        <button type="button" className={`${pill} text-ink-vermilion-text`} onClick={() => remove(item)}>Delete {what}</button>
        <button type="button" className={pill} onClick={() => setConfirming(null)}>Keep</button>
      </span>
    ) : (
      <button type="button" className="min-h-11 text-[13px] font-semibold text-fg-muted underline decoration-hair-strong underline-offset-4" onClick={() => setConfirming(item.id)}>
        Delete
      </button>
    );

  return (
    <section className="flex flex-col gap-3" aria-label="Photos and video">
      <h3 className="text-[15px] font-semibold">Photos</h3>
      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {photos.map((p, i) => (
            <li key={p.id} className="flex flex-col items-start gap-1">
              <Thumb item={p} label={`Photo ${i + 1} of this climb`} className="size-24" />
              {!readOnly && del(p, 'photo')}
            </li>
          ))}
        </ul>
      )}
      {photos.length === 0 && media.isSuccess && <p className="text-[15px] text-fg-muted">No photos yet.</p>}
      {!readOnly && photos.length < SETTER_CLIMB_MAX_PHOTOS && (
        <label className={`${pill} cursor-pointer self-start ${busy ? 'pointer-events-none opacity-40' : ''}`}>
          <input type="file" accept="image/*" className="sr-only" disabled={busy !== null} onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
          {busy === 'photo' ? 'Uploading photo…' : 'Add photo'}
        </label>
      )}

      <h3 className="pt-2 text-[15px] font-semibold">Video</h3>
      {video ? (
        <div className="flex flex-col items-start gap-2">
          <video src={video.url} controls playsInline preload="metadata" className="aspect-video w-full max-w-md rounded-lg bg-black" aria-label="Video of this climb" />
          <p className="text-[13px] text-fg-muted">{Math.round(video.durationS ?? 0)} seconds</p>
          {!readOnly && del(video, 'video')}
        </div>
      ) : (
        media.isSuccess && <p className="text-[15px] text-fg-muted">No video yet. Up to 60 seconds.</p>
      )}
      {!readOnly && (
        <label className={`${pill} cursor-pointer self-start ${busy ? 'pointer-events-none opacity-40' : ''}`}>
          <input type="file" accept="video/mp4,video/quicktime,video/webm" className="sr-only" disabled={busy !== null} onChange={(e) => { addVideo(e.target.files?.[0]); e.target.value = ''; }} />
          {busy === 'video' ? 'Uploading video…' : video ? 'Replace video' : 'Add video'}
        </label>
      )}
      {line && <p className="text-[15px] text-ink-vermilion-text" role="alert">{line}</p>}
    </section>
  );
}
