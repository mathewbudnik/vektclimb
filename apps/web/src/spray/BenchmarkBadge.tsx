// The Benchmark mark on a problem: the gym's setters picked it. Words with a small flag; never colour alone.
import { RemixIcon } from '../design/remixIcons';
import { benchmarkWord } from './listsCopy';

export function BenchmarkBadge({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span data-benchmark-badge className={`inline-flex items-center gap-1 font-medium ${size === 'sm' ? 'text-[13px]' : 'text-[15px]'}`}>
      <RemixIcon name="flag" className={size === 'sm' ? 'size-4' : 'size-5'} />
      {benchmarkWord}
    </span>
  );
}
