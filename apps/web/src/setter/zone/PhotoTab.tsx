// The Photo tab: the set's photos (media/SetPhotos), or a plain line saying why there are none to show.
import type { SetterRole, SetterSet, SetterWall } from '@vekt/shared';
import { useSetterGym } from '../api';
import { useMediaEnabled, useSetMedia } from '../apiMedia';
import { SetPhotos } from '../media/SetPhotos';

const note = 'px-4 py-6 text-[15px] text-fg-muted lg:px-0';

export function PhotoTab({ slug, wall, set, role }: { slug: string; wall: SetterWall; set: SetterSet | null; role: SetterRole }) {
  const on = useMediaEnabled();
  const gym = useSetterGym(slug);
  const media = useSetMedia(set?.id, on);
  if (!on) return <p className={note}>Set photos aren’t switched on for this gym yet.</p>;
  if (!set) return <p className={note}>Nothing is up on this wall.</p>;
  const photos = (media.data ?? []).filter((i) => i.kind === 'set_photo');
  if (photos.length === 0 && gym.data?.runByVekt !== true) return <p className={note}>No photo of this set.</p>;
  return <SetPhotos slug={slug} wall={wall} set={set} role={role} />;
}
