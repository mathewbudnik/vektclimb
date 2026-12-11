// Sign-out: nothing of the last player stays in memory (their lists, search, setter chip, photos and cached spray data).
import type { QueryClient } from '@tanstack/react-query';
import { clearStoredBrowse } from './browseFilter';
import { forgetVisits } from './browseSession';
import { dropAllPhotoUrls } from './usePhotoUrl';

export function clearSpraySession(qc: QueryClient): void {
  forgetVisits();
  clearStoredBrowse();
  dropAllPhotoUrls();
  qc.removeQueries({ queryKey: ['spray'] });
}
