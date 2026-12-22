// Something threw while drawing a page: a plain page with Reload and a way to the map, in place of the router's unstyled
// text. The shell is gone at this point (the error replaces it), so the page brings its own full height.
import type { ErrorComponentProps } from '@tanstack/react-router';
import { useEffect } from 'react';
import { Glass } from '../design/GlassButton';
import { reportError } from '../errorReport';
import { GlassLink, PlainPage } from '../settings/PlainPage';

export function ErrorPage({ error }: ErrorComponentProps) {
  useEffect(() => reportError(error), [error]);
  return (
    <div className="flex h-dvh flex-col">
      <PlainPage title="Something went wrong" back={false}>
        <Glass radius={25} className="inline-flex h-[50px] self-start rounded-full">
          <button type="button" onClick={() => window.location.reload()} className="flex h-full items-center px-6 text-[16px] font-semibold text-fg">
            Reload
          </button>
        </Glass>
        <GlassLink to="/">Open the map</GlassLink>
      </PlainPage>
    </div>
  );
}
