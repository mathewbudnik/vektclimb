// The player's projects (GET /api/me/projects): open ones, sent ones and the tries counted.
import { useQuery } from '@tanstack/react-query';
import type { Projects } from '@vekt/shared';

export const PROJECTS_KEY = ['projects'] as const;

async function fetchProjects(): Promise<Projects> {
  const res = await fetch('/api/me/projects', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/projects → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.ProjectsSchema.parse(await res.json());
}

export function useProjects(enabled: boolean) {
  return useQuery({ queryKey: PROJECTS_KEY, queryFn: fetchProjects, enabled, retry: false, staleTime: 30_000 });
}
