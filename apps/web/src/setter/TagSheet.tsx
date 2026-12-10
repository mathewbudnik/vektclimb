// Add or remove the gym's tags on the climbs picked on the wall screen.
import { useState } from 'react';
import type { SetterTag } from '@vekt/shared';
import { nClimbs } from './grades';
import { primary } from './SetterShell';
import { Sheet } from './Sheet';
import { StyleChips } from './StyleChips';

export function TagSheet({ count, tags: gymTags, busy, onApply, onClose }: { count: number; tags: SetterTag[]; busy: boolean; onApply: (add: string[], remove: string[]) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [tags, setTags] = useState<string[]>([]);
  return (
    <Sheet label="Tag climbs" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">Tag {nClimbs(count)}</h2>
      <div className="flex gap-2" role="group" aria-label="Add or remove">
        {(['add', 'remove'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className="min-h-11 flex-1 rounded-full border border-hair-strong px-4 text-[15px] font-semibold capitalize aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg">
            {m}
          </button>
        ))}
      </div>
      <StyleChips tags={gymTags} value={tags} onChange={setTags} />
      <button type="button" className={primary} disabled={busy || tags.length === 0} onClick={() => onApply(mode === 'add' ? tags : [], mode === 'remove' ? tags : [])}>
        {mode === 'add' ? 'Add' : 'Remove'} {tags.length} {tags.length === 1 ? 'tag' : 'tags'}
      </button>
      <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
