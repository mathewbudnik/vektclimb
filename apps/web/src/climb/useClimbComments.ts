// A climb's comments (GET/POST /api/climbs/:id/comments, DELETE /api/climb-comments/:id). Online only: the list is
// not stored for offline use. A post goes to the top of the first page, a delete leaves the list at once.
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { ClimbCommentSchema, ClimbCommentsPageSchema, type ClimbComment, type ClimbCommentsPage } from '@vekt/shared';
import { useRef } from 'react';
import { ApiError } from '../session';
import { nextCursorOf, postedInto, removedFrom, rowsOf, singleFlight, withCommentId, type CommentPages } from './comments';

export const climbCommentsKey = (climbId: string) => ['climb-comments', climbId] as const;
const base = (climbId: string) => `/api/climbs/${encodeURIComponent(climbId)}/comments`;

export async function fetchCommentsPage(climbId: string, cursor: string): Promise<ClimbCommentsPage> {
  const res = await fetch(`${base(climbId)}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, { credentials: 'same-origin' });
  const json: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (json as { error?: string }).error ?? 'failed');
  return ClimbCommentsPageSchema.parse(json);
}

export function postClimbComment(climbId: string, body: string): Promise<ClimbComment> {
  return withCommentId(`climb:${climbId}`, body, async (id) => {
    const res = await fetch(base(climbId), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, body }),
    });
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, (json as { error?: string }).error ?? 'failed');
    return ClimbCommentSchema.parse(json);
  });
}

export async function deleteClimbComment(id: string): Promise<void> {
  const res = await fetch(`/api/climb-comments/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok && res.status !== 404) throw new ApiError(res.status, 'failed'); // 404: already gone
}

export function useClimbComments(climbId: string) {
  const qc = useQueryClient();
  const key = climbCommentsKey(climbId);
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => fetchCommentsPage(climbId, pageParam),
    initialPageParam: '',
    getNextPageParam: nextCursorOf,
  });
  const posting = useRef(singleFlight());
  const rows = rowsOf(q.data as CommentPages | undefined);
  return {
    status: q.status,
    error: q.error as unknown,
    rows,
    total: q.data?.pages[0]?.total ?? rows.length,
    hasNext: q.hasNextPage,
    fetchingNext: q.isFetchingNextPage,
    loadMore: () => {
      if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
    },
    retry: () => void q.refetch(),
    /** Resolves true when posted; throws the ApiError (or a network error) otherwise. A second call while one is out resolves false. */
    post: async (body: string): Promise<boolean> => {
      if (!posting.current.start()) return false;
      try {
        const c = await postClimbComment(climbId, body);
        qc.setQueryData<CommentPages | undefined>(key, (d) => postedInto(d, c));
        return true;
      } finally {
        posting.current.end();
      }
    },
    remove: async (id: string): Promise<void> => {
      await deleteClimbComment(id);
      qc.setQueryData<CommentPages | undefined>(key, (d) => removedFrom(d, id));
    },
    /** After a report or block: the server now hides what the viewer reported or blocked. */
    refresh: () => void qc.invalidateQueries({ queryKey: key }),
  };
}
