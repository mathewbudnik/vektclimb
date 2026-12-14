// The crown line under the map's view switch: who holds the most walls, and what it takes to pass them.
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { crownText, type CrownLine as CrownLineData } from './crown';

/** "Crown Sam · 9": the word "Crown" in normal weight, the name and count in semibold. */
function Left({ text }: { text: string }) {
  if (text === 'Crown open') return <span className="min-w-0 flex-1 truncate text-fg">{text}</span>;
  if (!text.startsWith('Crown ')) return <span className="min-w-0 flex-1 truncate font-semibold text-fg">{text}</span>;
  return (
    <span className="min-w-0 flex-1 truncate text-fg">
      Crown <span className="font-semibold">{text.slice('Crown '.length)}</span>
    </span>
  );
}

/** "You 3 · 2 sends to it": a leading "You N" in yours, semibold. */
function Right({ text }: { text: string }) {
  const m = /^(You \d+)(.*)$/.exec(text);
  if (!m) return <span className="shrink-0 text-fg-muted">{text}</span>;
  return (
    <span className="shrink-0 text-fg-muted">
      <span className="font-semibold text-yours">{m[1]}</span>
      {m[2]}
    </span>
  );
}

export function CrownLine({ line, onOpen }: { line: CrownLineData; onOpen: () => void }) {
  const { left, right } = crownText(line);
  return (
    <GlassButton
      shape="capsule"
      radius={20}
      data-crown-line
      onClick={onOpen}
      className="h-10 min-w-0 gap-2 self-stretch px-3.5 text-left text-[13px] lg:max-w-[420px]"
    >
      <RemixIcon name="crown" className="size-4 shrink-0 text-fg" />
      <Left text={left} />
      {right && <Right text={right} />}
      <RemixIcon name="caretDown" className="size-4 shrink-0 -rotate-90 text-fg-muted" />
    </GlassButton>
  );
}
