import { pressFeedback } from './haptics';
import { VektGlyph } from './icons';

type LogButtonProps = {
  /** Climbs selected this session. */
  count: number;
  disabled?: boolean;
  onPress?: () => void;
};

/** Tactile Duolingo-style primary log trigger (disabled until at least one climb is picked). */
export function LogButton({ count, disabled = false, onPress }: LogButtonProps) {
  const off = disabled || count <= 0;
  return (
    <button
      type="button"
      disabled={off}
      aria-label={count <= 0 ? 'Log, nothing selected' : off ? `Log ${count}, unavailable` : `Log ${count}`}
      onPointerDown={() => !off && pressFeedback('commit')}
      onClick={() => !off && onPress?.()}
      className="vekt-cta min-w-[104px] text-[15px]"
    >
      <VektGlyph name="send" size={18} />
      <span>{count > 0 ? `Log ${count}` : 'Log'}</span>
    </button>
  );
}
