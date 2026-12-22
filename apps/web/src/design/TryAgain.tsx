import { GlassTile } from './sheetKit';

/** The app's one Try again (D30): an ordinary 44 px glass pill, as wide as its words, under the line that says what failed. */
export function TryAgain({ onTap, name = 'retry' }: { onTap: () => void; name?: string }) {
  return (
    <GlassTile name={name} onTap={onTap} className="inline-flex h-11 shrink-0 items-center self-start rounded-full px-5 text-[15px] font-semibold">
      Try again
    </GlassTile>
  );
}
