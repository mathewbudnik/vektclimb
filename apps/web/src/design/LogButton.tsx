import { pressFeedback } from './haptics';

type LogButtonProps = {
  /** Climbs selected this session. */
  count: number;
  disabled?: boolean;
  onPress?: () => void;
};

/** The one accent action on the wall sheet. Ink-on-vermilion keeps WCAG AA (≈4.7:1). */
export function LogButton({ count, disabled = false, onPress }: LogButtonProps) {
  const off = disabled || count <= 0;
  return (
    <button
      type="button"
      disabled={off}
      aria-label={count <= 0 ? 'LOG, nothing selected' : off ? `LOG ${count}, unavailable` : `LOG ${count}`}
      onPointerDown={() => !off && pressFeedback('commit')}
      onClick={() => !off && onPress?.()}
      className={[
        'vekt-press flex h-16 min-w-36 items-stretch rounded-xs border',
        off
          ? 'cursor-not-allowed border-dashed border-hair-strong text-fg-muted'
          : 'border-ink bg-vermilion text-ink',
      ].join(' ')}
    >
      <span className="vekt-display flex flex-1 items-center px-4 text-[28px]">LOG</span>
      <span
        className={[
          'vekt-mono flex w-14 items-center justify-center border-l text-lg tabular-nums',
          off ? 'border-dashed border-hair-strong' : 'border-ink',
        ].join(' ')}
      >
        {String(Math.max(0, count)).padStart(2, '0')}
      </span>
    </button>
  );
}
