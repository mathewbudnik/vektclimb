// Map-first: a spray problem, comment or list is reported in the glass form (the kit's check rows and tiles), not in the
// safety sheet's radios with an underlined Send.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GlassReport, type SprayReportTarget } from './GlassReport';

const html = (type: SprayReportTarget['type']) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <GlassReport target={{ type, id: 'x1' }} onDone={() => {}} />
    </QueryClientProvider>,
  );

describe('the glass report form', () => {
  it.each(['spray_problem', 'spray_comment', 'spray_list'] as const)('%s: the reasons as kit rows and a Send tile', (type) => {
    const h = html(type);
    expect(h).toContain(`data-report-form="${type}"`);
    expect(h).toContain('data-row="reason-spam"');
    expect(h).toContain('data-row="reason-other"');
    expect(h).toContain('data-control="report-send"');
    expect(h).not.toContain('underline');
    expect(h).not.toContain('role="radiogroup"');
  });
});
