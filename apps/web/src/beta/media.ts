// A picked video, read on the phone before it uploads: its length, a poster frame, and whether we take it.
import { BETA_MAX_BYTES, betaTypeOf } from '@vekt/shared';

/** The client's length limit: 60 s plus a half-second of slack for how phones round. */
const MAX_MS = 60_500;
const POSTER_MAX_PX = 360;
const READ_TIMEOUT_MS = 8_000;

export const TOO_LONG = 'Up to 60 seconds: trim it in Photos first';
export const TOO_BIG = 'Over 100 MB: trim it or record at 1080p';
export const WRONG_TYPE = "This video type won't play here. Try an .mp4 or .mov";

/** Some phones hand over a .mov or .mp4 with no type; the name says what it is. */
const BY_NAME: Record<string, 'video/quicktime' | 'video/mp4'> = { mov: 'video/quicktime', mp4: 'video/mp4' };

/** The Content-Type to upload with, or null when the server won't take it. */
export function clipContentType(file: File): string | null {
  if (file.type) return betaTypeOf(file.type);
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? '';
  return BY_NAME[ext] ?? null;
}

/** Why this clip can't be posted, in the sheet's words, or null. A length of 0 means unknown, and passes. */
export function clipProblem(file: File, durationMs: number): string | null {
  if (clipContentType(file) === null) return WRONG_TYPE;
  if (durationMs > MAX_MS) return TOO_LONG;
  if (file.size > BETA_MAX_BYTES) return TOO_BIG;
  return null;
}

/** Length and a JPEG poster from an off-screen video. Either comes back empty (0, null) when the phone can't read it. */
export function readClip(file: File): Promise<{ durationMs: number; poster: Blob | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    let durationMs = 0;
    let settled = false;
    const finish = (poster: Blob | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve({ durationMs, poster });
    };
    const timer = setTimeout(() => finish(null), READ_TIMEOUT_MS);

    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.onerror = () => finish(null);
    video.onloadedmetadata = () => {
      const d = video.duration;
      if (!Number.isFinite(d) || d <= 0) return finish(null);
      durationMs = Math.round(d * 1000);
      video.currentTime = Math.min(1, d / 2);
    };
    video.onseeked = () => {
      const scale = Math.min(1, POSTER_MAX_PX / Math.max(video.videoWidth, video.videoHeight, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx || video.videoWidth === 0) return finish(null);
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => finish(blob), 'image/jpeg', 0.8);
      } catch {
        finish(null);
      }
    };
    video.src = url;
  });
}

/** 24000 → "0:24". */
export const clipLength = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** A clip with no poster: a neutral dark gradient, the same in both themes. */
export const NO_POSTER = 'bg-[linear-gradient(160deg,#5b5864,#2b2a30)]';
