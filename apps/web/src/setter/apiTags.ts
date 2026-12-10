// The gym's climb tags (built-ins and its own, removed ones flagged), read once and shared by every tag picker and label.
// A failed read is retried, as every setter read is: until it lands, a gym tag can only read "Gym tag".
import { useQuery } from '@tanstack/react-query';
import type { SetterTag } from '@vekt/shared';
import { call } from './api';

export const gymTagsOptions = (slug: string) => ({ queryKey: ['setter', 'tags', slug], queryFn: () => call<SetterTag[]>('GET', `/gyms/${slug}/tags`) });

export const useGymTags = (slug: string) => useQuery(gymTagsOptions(slug));
