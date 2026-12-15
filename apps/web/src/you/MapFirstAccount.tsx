// Settings, with the map-first switch on: the setter tools entry and Sign out move here from You (build step 10).
// The sheet kit's rows, the same ones the Settings sheet's Account group uses (mapfirst/sheets/SettingsSheet.tsx).
// Today nothing draws it: with the switch on /settings opens that sheet instead of the Settings page, and with the switch
// off this section hides itself. It goes when build step 13 retires the Settings page.
import { defaultInk } from '@vekt/shared';
import { useRouter } from '@tanstack/react-router';
import { SheetRows } from '../design/sheetKit';
import { useGameOn } from '../gym/useGameOn';
import { mapFirstOn } from '../map/mapFirst';
import { SetterRow, SignOutRow } from '../mapfirst/sheets/SettingsSheet';
import { useMe } from '../session';
import { InkPage } from '../settings/MapPages';
import { GroupLabel } from '../settings/rows';

export function MapFirstAccount() {
  const me = useMe();
  const gameOn = useGameOn();
  const router = useRouter();
  if (!mapFirstOn()) return null;
  const ink = gameOn && me.data?.profileComplete === true ? (me.data.ink ?? defaultInk(me.data.id)) : null;
  return (
    <section data-settings-account className="pb-4">
      {ink && (
        <>
          <GroupLabel>Your ink</GroupLabel>
          <InkPage current={ink} />
        </>
      )}
      <GroupLabel>Account</GroupLabel>
      <SheetRows>
        <SetterRow go={(href) => void router.navigate({ href })} />
        <SignOutRow onSignedOut={() => {}} />
      </SheetRows>
    </section>
  );
}
