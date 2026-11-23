import { pressFeedback } from './haptics';

type LogButtonProps = {
  /** Climbs selected this session. */
  count: number;
  disabled?: boolean;
  onPress?: () => void;
};

/** A plain underlined text action, like the wall sheet's. */
export function LogButton({ count, disabled = false, onPress }: LogButtonProps) {
  const off = disabled || count <= 0;
  return (
    <button
      type="button"
      disabled={off}
      aria-label={count <= 0 ? 'Log, nothing selected' : off ? `Log ${count}, unavailable` : `Log ${count}`}
      onPointerDown={() => !off && pressFeedback('commit')}
      onClick={() => !off && onPress?.()}
      className="vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-40"
    >
      {count > 0 ? `Log ${count}` : 'Log'}
    </button>
  );
}
