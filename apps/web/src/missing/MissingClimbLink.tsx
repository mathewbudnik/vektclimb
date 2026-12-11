// A text button that opens the missing-climb sheet. Signed-in climbers with a finished profile only.
import { useState } from 'react';
import { Sheet } from '../safety/PersonMenu';
import { useMe } from '../session';
import { LINK, TITLE } from './copy';
import { MissingClimbSheet } from './MissingClimbSheet';

const link = 'vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4 text-fg-muted';

export function MissingClimbLink({ gym, wallId, wallName }: { gym: string; wallId: string; wallName: string }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  if (me.data?.profileComplete !== true) return null;
  const close = () => setOpen(false);
  return (
    <div className="flex flex-col items-start px-4 pt-2">
      <button type="button" data-missing-climb onClick={() => setOpen(true)} className={link}>
        {LINK}
      </button>
      {open && (
        <Sheet title={TITLE} onClose={close}>
          <MissingClimbSheet gym={gym} wallId={wallId} wallName={wallName} onDone={close} />
        </Sheet>
      )}
    </div>
  );
}
