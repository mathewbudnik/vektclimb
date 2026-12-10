// Automated reports: a head setter picks monthly or quarterly and who gets it. The worker makes one stored run per
// finished period. Nothing is emailed yet (email is off), so a run is only kept and read here.
import { z } from 'zod';

export const REPORT_PERIODS = ['month', 'quarter'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export const NewAutoReportSchema = z.object({
  name: z.string().trim().min(1).max(60),
  period: z.enum(REPORT_PERIODS),
  contactIds: z.array(z.string().min(1).max(64)).max(50),
});
export type NewAutoReport = z.infer<typeof NewAutoReportSchema>;

export const ReportRunSchema = z.object({
  id: z.string().min(1).max(64),
  from: z.string(),
  to: z.string(),
  createdAt: z.number(),
  sent: z.boolean(),
  sendNote: z.string().nullable(),
});
export type ReportRun = z.infer<typeof ReportRunSchema>;
/** What "Make it now" answers: the run, and whether it rebuilt one that was already there. */
export const ReportRunMadeSchema = ReportRunSchema.extend({ remade: z.boolean() });

export const AutoReportConfigSchema = NewAutoReportSchema.extend({ id: z.string().min(1).max(64), runs: z.array(ReportRunSchema) });
export const AutoReportsSchema = z.object({ configs: z.array(AutoReportConfigSchema) });
export type AutoReportConfig = z.infer<typeof AutoReportConfigSchema>;
export const ReportRunHtmlSchema = z.object({ html: z.string() });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parts = (day: string) => {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return { y, label: `${MONTHS[m - 1] ?? ''} ${d}` };
};

/** "Nov 1 – Nov 30, 2026"; across a year boundary each end carries its year. */
export function rangeLabel(from: string, to: string): string {
  const a = parts(from);
  const b = parts(to);
  return a.y === b.y ? `${a.label} – ${b.label}, ${b.y}` : `${a.label}, ${a.y} – ${b.label}, ${b.y}`;
}
