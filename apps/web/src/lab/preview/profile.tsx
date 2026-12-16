// Preview of the glass profile and session sheets for stills: /lab/preview/profile. Your own profile by default;
// `?user=<id>` another climber's; `?session=<id>` the session sheet instead; `?d=small|half|full` the starting height
// (the profile opens full, a session half). Data comes from the API as in the app (the capture script mocks it).
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { GlassTile, type Detent } from '../../design/sheetKit';
import { ProfileSheet } from '../../mapfirst/sheets/ProfileSheet';
import { SessionSheet } from '../../mapfirst/sheets/SessionSheet';

const read = () => {
  const q = new URLSearchParams(window.location.search);
  const d = q.get('d');
  return { user: q.get('user') ?? undefined, session: q.get('session'), detent: d === 'small' || d === 'half' || d === 'full' ? (d as Detent) : undefined };
};

export default function ProfilePreview() {
  const [{ user, session, detent }] = useState(read);
  const [open, setOpen] = useState(true);
  return (
    <div data-profile-preview data-closed={!open || undefined} className="fixed inset-0 overflow-hidden bg-[#121214] text-[#F2F2F3]">
      {!open && (
        <div className="grid h-full place-items-center">
          <GlassTile name="reopen" onTap={() => setOpen(true)} className="type-label flex h-[44px] items-center rounded-full px-6">
            Open again
          </GlassTile>
        </div>
      )}
      <AnimatePresence>
        {open &&
          (session ? (
            <SessionSheet key="session" sessionId={session} detent={detent} onClose={() => setOpen(false)} />
          ) : (
            <ProfileSheet key="profile" userId={user} detent={detent} onClose={() => setOpen(false)} />
          ))}
      </AnimatePresence>
    </div>
  );
}
