// The gym's climb tags (built-ins and its own, removed ones flagged), read once and shared by every tag picker and label.
import { useQuery } from '@tanstack/react-query';
import type { SetterTag } from '@vekt/shared';
import { call } from './api';

export const useGymTags = (slug: string) =>
  useQuery({ queryKey: ['setter', 'tags', slug], queryFn: () => call<SetterTag[]>('GET', `/gyms/${slug}/tags`), retry: false });
