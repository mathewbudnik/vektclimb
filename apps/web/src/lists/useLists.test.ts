import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

let qc: QueryClient;
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<typeof import('@tanstack/react-query')>()), useQueryClient: () => qc }));
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), deleteList: async () => {} }));

const { useListActions } = await import('./useLists');
const { listKey, MY_LISTS_KEY } = await import('./api');

describe('deleting a list', () => {
  it('refreshes your lists, never refetches the deleted page, and drops it from the cache', async () => {
    qc = new QueryClient();
    qc.setQueryData(listKey('L1'), { id: 'L1' });
    qc.setQueryData(MY_LISTS_KEY, { lists: [] });
    const inv = vi.spyOn(qc, 'invalidateQueries');
    await useListActions().remove('L1');
    expect(inv).toHaveBeenCalledTimes(1);
    expect(inv.mock.calls[0]![0]).toEqual({ queryKey: MY_LISTS_KEY });
    expect(qc.getQueryData(listKey('L1'))).toBeUndefined();
  });
});
