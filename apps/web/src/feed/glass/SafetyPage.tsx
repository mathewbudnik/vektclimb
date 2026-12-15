// Report and Block pushed inside a glass sheet (map-first, 2026-12-14), as the glass climb sheet pushes its report page:
// the sheet's own Back, title and Close, with the climb sheet's report and block forms (climbsheet/forms.tsx) as the
// body, one form each app-wide. Nothing opens over the glass sheet.
import { BlockForm, ReportForm } from '../../climbsheet/forms';

/** What is reported or blocked: a climber (from a session's More or a comment's), one comment, or a list. */
export type Safety = { kind: 'player' | 'comment' | 'list'; id: string; name: string; step: 'report' | 'block' };

/** The page's title and quiet line: "Report" over "Sam Patel", "Sam Patel's comment" or the list's name; "Block" over "Sam Patel". */
export const safetyHead = (s: Safety): { title: string; sub: string } => ({
  title: s.step === 'block' ? 'Block' : 'Report',
  sub: s.kind === 'comment' ? `${s.name}'s comment` : s.name,
});

/**
 * The page's body. A sent report on a climber offers Block next (the step changes in place); Done, Cancel and a finished
 * block go back. `onSent` runs once a report is sent or a climber blocked, to refresh what was reported.
 */
export function SafetyBody({ safety, onStep, onSent, onBack }: { safety: Safety; onStep: (s: Safety) => void; onSent: () => void; onBack: () => void }) {
  return (
    <div data-safety-page={safety.step}>
      {safety.step === 'report' ? (
        <ReportForm target={{ type: safety.kind, id: safety.id }} onDone={onBack} onSent={onSent} onBlock={safety.kind === 'player' ? () => onStep({ ...safety, step: 'block' }) : undefined} />
      ) : (
        <BlockForm
          userId={safety.id}
          onBlocked={() => {
            onSent();
            onBack();
          }}
          onCancel={onBack}
        />
      )}
    </div>
  );
}
