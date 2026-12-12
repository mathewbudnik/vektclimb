// The gym-wide spray pages' addresses and the fixed browse filter behind each of Liked, Sent, Saved and My climbs. Pure.
import { DEFAULT_BROWSE, type BrowseState } from './browseFilter';

export const GYM_SHOWS = ['liked', 'sent', 'saved', 'mine'] as const;
export type GymShow = (typeof GYM_SHOWS)[number];

export const showTitle: Record<GymShow, string> = { liked: 'Liked', sent: 'Sent', saved: 'Saved', mine: 'My climbs' };

export const showEmpty: Record<GymShow, string> = {
  liked: 'No liked climbs on this wall yet.',
  sent: 'Nothing sent on this wall yet.',
  saved: 'Nothing saved on this wall yet.',
  mine: "You haven't set a climb on this wall yet.",
};

/** A missing or unknown `show` reads as Liked. */
export const parseShow = (v: unknown): GymShow => GYM_SHOWS.find((s) => s === v) ?? 'liked';

/** Built from the defaults, never from the wall's remembered filters. */
export const showState = (show: GymShow): BrowseState => ({
  ...DEFAULT_BROWSE,
  ...(show === 'liked' ? { liked: true } : show === 'sent' ? { sent: 'sent' as const } : show === 'saved' ? { saved: true } : { view: 'mine' as const }),
});

export function gymSprayHref(slug: string, page: GymShow | 'lists' | 'leaderboard'): string {
  const base = `/spray/gym/${encodeURIComponent(slug)}`;
  return page === 'lists' || page === 'leaderboard' ? `${base}/${page}` : `${base}/climbs?show=${page}`;
}
