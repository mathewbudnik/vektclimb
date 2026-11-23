import { clockTime } from './territoryCopy';

const TEXT_ACTION = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4';

/**
 * No connection. With a saved map: when it is from. Without one there is no time to give, so the line
 * says only that VEKT can't be reached.
 */
export function OfflineNotice({ since, onRetry, short = false }: { since: number | null; onRetry: () => void; short?: boolean }) {
  return (
    <div data-offline className="mt-1 max-w-[46ch]">
      <p className="text-[15px] leading-[1.4]">
        {since === null
          ? 'Can’t reach VEKT. Check your connection and try again.'
          : short
            ? `Can’t reach VEKT. Walls may have changed hands since ${clockTime(since)}.`
            : `Can’t reach VEKT. This is the map from ${clockTime(since)}, so walls may have changed hands since.`}
      </p>
      <button type="button" onClick={onRetry} className={`${TEXT_ACTION} -ml-2`}>
        Try again
      </button>
    </div>
  );
}
