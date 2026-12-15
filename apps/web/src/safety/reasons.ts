// What a report can say, by what is reported (spec C1 §4), and the thanks line after one. Shared by the report sheet
// (ReportSheet.tsx, switch off) and the glass report form (climbsheet/forms.tsx), so the two always offer the same.
import type { ClimbReportReason, ReportReason, ReportTarget } from '@vekt/shared';

const PERSON_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate', label: 'Hate' },
  { value: 'sexual', label: 'Sexual content' },
  { value: 'violence', label: 'Violence or threats' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'other', label: 'Something else' },
];

const CLIMB_REASONS: { value: ClimbReportReason; label: string }[] = [
  { value: 'loose_hold', label: 'Loose or spinning hold' },
  { value: 'broken_hold', label: 'Broken hold' },
  { value: 'safety', label: 'Safety problem' },
  { value: 'wrong_info', label: 'Wrong grade or colour' },
  { value: 'other', label: 'Something else' },
];

export const reasonsFor = (type: ReportTarget): { value: ReportReason | ClimbReportReason; label: string }[] => (type === 'climb' ? CLIMB_REASONS : PERSON_REASONS);

export const thanksLine = (type: ReportTarget): string => (type === 'climb' ? 'Thanks. Sent to the gym team.' : "Thanks. We'll take a look.");
