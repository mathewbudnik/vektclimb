// Settings → Delete account: what goes, the 30 days to change your mind, an export first, then the red button.
// The same page the settings sheet pushes (settings/AccountPages.tsx), on a plain page with a glass Back.
import { useRouter } from '@tanstack/react-router';
import { DeletePage } from '../settings/AccountPages';
import { GlassLink, PlainPage } from '../settings/PlainPage';
import { useMe } from '../session';

export function DeleteAccountScreen() {
  const me = useMe();
  const router = useRouter();
  let body;
  if (me.isPending)
    body = (
      <p className="type-body text-[#9A99A2]" aria-busy="true">
        Loading
      </p>
    );
  else if (!me.data || me.data.birthYear == null)
    body = (
      <>
        <p className="type-body">Sign in to delete your account.</p>
        <GlassLink to="/onboarding">Sign in</GlassLink>
      </>
    );
  // The page's groups sit 16 px in from the content edge, as they do in the sheet.
  else
    body = (
      <div className="-mx-4 -mt-5">
        <DeletePage onDeleted={() => router.navigate({ to: '/' })} />
      </div>
    );

  return <PlainPage title="Delete account">{body}</PlainPage>;
}
