// Add or remove the gym's tags on the climbs picked on the wall screen: many climbs at once, the main way to tag
// (owner 2026-12-09). The tags are rows with a check circle in their groups (owner 2026-12-13: rows and a check list,
// no walls of pills), the count of picks on the one filled button.
import { useState } from 'react';
import type { SetterTag } from '@vekt/shared';
import { Btn, CheckRow, Segmented, caption, rows } from './fields';
import { nClimbs } from './grades';
import { Sheet } from './Sheet';
import { TagBadge } from './TagBadge';
import { BUILTIN_SETTER_TAGS, groupTags } from './tags';

export function TagSheet({ count, tags: gymTags, busy, onApply, onClose }: { count: number; tags: SetterTag[]; busy: boolean; onApply: (add: string[], remove: string[]) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [tags, setTags] = useState<string[]>([]);
  // Before the gym's tags load, the built-ins, so the sheet is never empty.
  const groups = groupTags(gymTags.length > 0 ? gymTags : BUILTIN_SETTER_TAGS, { keep: tags });
  const tap = (key: string) => setTags(tags.includes(key) ? tags.filter((t) => t !== key) : [...tags, key]);
  const n = tags.length;
  const footer = (
    <div className="flex gap-2">
      <Btn onClick={onClose}>Cancel</Btn>
      <Btn kind="fill" className="flex-1" disabled={busy || n === 0} onClick={() => onApply(mode === 'add' ? tags : [], mode === 'remove' ? tags : [])}>
        {mode === 'add' ? 'Add' : 'Remove'} {n} {n === 1 ? 'tag' : 'tags'}
      </Btn>
    </div>
  );
  return (
    <Sheet label="Tag climbs" onClose={onClose} footer={footer}>
      <h2 className="type-title">Tag {nClimbs(count)}</h2>
      <Segmented
        label="Add or remove"
        value={mode}
        options={[
          { value: 'add', label: 'Add' },
          { value: 'remove', label: 'Remove' },
        ]}
        onChange={setMode}
      />
      {groups.map((g) => (
        <section key={g.type} aria-label={g.title} className="flex flex-col">
          <h3 className={`px-1 pb-2 ${caption}`}>{g.title}</h3>
          <div className={rows}>
            {g.tags.map((t) => (
              <CheckRow key={t.key} checked={tags.includes(t.key)} onTap={() => tap(t.key)}>
                <TagBadge tag={t} size="size-6" />
                <span className="truncate">{t.name}</span>
              </CheckRow>
            ))}
          </div>
        </section>
      ))}
    </Sheet>
  );
}
