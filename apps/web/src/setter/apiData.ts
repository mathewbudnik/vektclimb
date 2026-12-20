// Track C's calls: what climbers see, the gym's tag choice, feedback, engagement, the report additions and the CSV links.
import { useQuery } from '@tanstack/react-query';
import {
  AutoReportConfigSchema,
  AutoReportsSchema,
  ReportRunHtmlSchema,
  ReportRunMadeSchema,
  ClimberViewReadSchema,
  RealGradesSchema,
  GymMenuSchema,
  ContactSchema,
  ContactsSchema,
  EngagementSchema,
  SetterFeedbackSchema,
  SetterReportClimbsPlusSchema,
  SetterReportSettersPlusSchema,
  type AutoReportConfig,
  type NewAutoReport,
  type ReportRun,
  type ClimberView,
  type ClimberViewRead,
  type RealGrades,
  type GymMenu,
  type Contact,
  type NewContact,
  type Engagement,
  type SetterFeedback,
  type SetterReportClimbsPlus,
  type SetterReportSettersPlus,
} from '@vekt/shared';
import { call } from './api';

export const DATA_KEYS = {
  view: (slug: string) => ['setter', 'data', 'view', slug] as const,
  gymMenu: (slug: string) => ['setter', 'data', 'gym-menu', slug] as const,
  contacts: (slug: string) => ['setter', 'data', 'contacts', slug] as const,
  autoReports: (slug: string) => ['setter', 'data', 'auto-reports', slug] as const,
  feedback: (slug: string, mine: boolean) => ['setter', 'data', 'feedback', slug, mine] as const,
  engagement: (slug: string) => ['setter', 'data', 'engagement', slug] as const,
  climbs: (slug: string) => ['setter', 'data', 'climbs', slug] as const,
  setters: (slug: string, from: string, to: string) => ['setter', 'data', 'setters', slug, from, to] as const,
};

export const useClimberView = (slug: string) =>
  useQuery({ queryKey: DATA_KEYS.view(slug), queryFn: async (): Promise<ClimberViewRead> => ClimberViewReadSchema.parse(await call('GET', `/gyms/${slug}/climber-view`)), retry: false });

/** What is up now, with the grades the climber map may be hiding. */
export const useRealGrades = (slug: string) =>
  useQuery({ queryKey: ['setter', 'real-grades', slug], queryFn: async (): Promise<RealGrades> => RealGradesSchema.parse(await call('GET', `/gyms/${slug}/real-grades`)), retry: false });

export const saveClimberView = async (slug: string, v: ClimberView) => ClimberViewReadSchema.parse(await call('PUT', `/gyms/${slug}/climber-view`, v));

export const useGymMenu = (slug: string) =>
  useQuery({ queryKey: DATA_KEYS.gymMenu(slug), queryFn: async (): Promise<GymMenu> => GymMenuSchema.parse(await call('GET', `/gyms/${slug}/gym-menu`)), retry: false });

export const saveGymMenu = async (slug: string, menu: GymMenu) => GymMenuSchema.parse(await call('PUT', `/gyms/${slug}/gym-menu`, menu));

export const useContacts = (slug: string) =>
  useQuery({ queryKey: DATA_KEYS.contacts(slug), queryFn: async (): Promise<Contact[]> => ContactsSchema.parse(await call('GET', `/gyms/${slug}/contacts`)).contacts, retry: false });

export const addContact = async (slug: string, c: NewContact) => ContactSchema.parse(await call('POST', `/gyms/${slug}/contacts`, c));
export const saveContact = async (id: string, c: NewContact) => ContactSchema.parse(await call('PUT', `/contacts/${id}`, c));
export const removeContact = async (id: string) => void (await call('DELETE', `/contacts/${id}`));

export const useAutoReports = (slug: string) =>
  useQuery({ queryKey: DATA_KEYS.autoReports(slug), queryFn: async (): Promise<AutoReportConfig[]> => AutoReportsSchema.parse(await call('GET', `/gyms/${slug}/auto-reports`)).configs, retry: false });

export const addAutoReport = async (slug: string, r: NewAutoReport) => AutoReportConfigSchema.parse(await call('POST', `/gyms/${slug}/auto-reports`, r));
export const saveAutoReport = async (id: string, r: NewAutoReport) => AutoReportConfigSchema.omit({ runs: true }).parse(await call('PUT', `/auto-reports/${id}`, r));
export const removeAutoReport = async (id: string) => void (await call('DELETE', `/auto-reports/${id}`));
export const makeReportNow = async (id: string): Promise<ReportRun & { remade: boolean }> => ReportRunMadeSchema.parse(await call('POST', `/auto-reports/${id}/run`));
export const useRunHtml = (runId: string | null) =>
  useQuery({ queryKey: ['setter', 'data', 'auto-report-run', runId] as const, queryFn: async () => ReportRunHtmlSchema.parse(await call('GET', `/auto-report-runs/${runId}`)).html, enabled: runId != null, retry: false });

export const useFeedback = (slug: string, mine: boolean) =>
  useQuery({
    queryKey: DATA_KEYS.feedback(slug, mine),
    queryFn: async (): Promise<SetterFeedback> => SetterFeedbackSchema.parse(await call('GET', `/gyms/${slug}/feedback${mine ? '?mine=1' : ''}`)),
    retry: false,
  });

export const useEngagement = (slug: string) =>
  useQuery({ queryKey: DATA_KEYS.engagement(slug), queryFn: async (): Promise<Engagement> => EngagementSchema.parse(await call('GET', `/gyms/${slug}/reports/engagement`)), retry: false });

/** The Climbs report with the setter climb ids (for the editor link) and setter ids (for the roll-up). */
export const useClimbsReportPlus = (slug: string) =>
  useQuery({ queryKey: DATA_KEYS.climbs(slug), queryFn: async (): Promise<SetterReportClimbsPlus> => SetterReportClimbsPlusSchema.parse(await call('GET', `/gyms/${slug}/reports/climbs`)), retry: false });

/** The Setters report with walls set, climbs per set and most-set colour. */
export const useSettersReportPlus = (slug: string, from: string, to: string, enabled = true) =>
  useQuery({
    queryKey: DATA_KEYS.setters(slug, from, to),
    queryFn: async (): Promise<SetterReportSettersPlus> => SetterReportSettersPlusSchema.parse(await call('GET', `/gyms/${slug}/reports/setters?from=${from}&to=${to}`)),
    enabled,
    retry: false,
  });

/** A CSV download's address: a plain link, since the file comes back as an attachment, not JSON. */
export const csvHref = (slug: string, file: string, params: Record<string, string | undefined> = {}): string => {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1]));
  const s = q.toString();
  return `/api/setter/gyms/${encodeURIComponent(slug)}/export/${file}${s ? `?${s}` : ''}`;
};
