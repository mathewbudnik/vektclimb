# Setter round 3, track M: photos and video (task plan)

2026-12-07. Track M of `2026-12-07-setter-round3.md`. Built and tested against local R2 only; R2 stays off on the account.

## Decisions

- **Binding.** A second, optional binding `SETTER_MEDIA` to the same `vektclimb-assets` bucket, not the beta `BETA` binding. Reading `beta.ts`: every beta route keys "is beta on" off `env.BETA`, so sharing it would make the two features switch on together. A separate binding lets the owner turn either on alone, and beta video is untouched. The binding line in `wrangler.jsonc` is a comment beside the beta one.
- **Keys.** `setter/<gym>/<kind>/<id>.<ext>`, kind `climb_photo`, `climb_video`, `set_photo`.
- **Limits** (checked on the server before anything is written): photos JPEG, PNG, WebP, HEIC/HEIF up to 12 MB; video MP4, MOV, WebM (beta's type list) up to 100 MB and 60 seconds. The length is the browser's reading of the file (`durationS` on the upload), as beta video does; over 60 is refused, not clamped. At most 6 photos per climb, 1 video per climb (a new one replaces it), 10 photos per set.
- **Who.** Staff of that gym only, in a gym run by VEKT. A climb in a planned set: its holder or an admin (round 1's rule). A climb that is up: any staff. A stripped climb is read only. Set photos: any staff.
- **Signed URLs.** The same HMAC approach as `signMedia`, with its own key prefix (`setter-media:`), so a beta URL can never open setter media or the reverse. Valid one hour, bucketed to 10 minutes.
- **Photos downscaled in the browser** to a 2,000 px longest side, JPEG. A file the browser can't decode (HEIC outside Safari) goes up as it is, within the 12 MB limit.
- **Hidden without the binding.** `GET /api/setter/media/status` answers `{enabled:false}`; every component renders nothing; every other media route answers 503 `media_off`.
- **Clean-up.** Delete marks the row and removes the object. Deleting a climb (`strip.ts`) and publishing only the finished climbs (`sets.ts`, which deletes the rest) remove those climbs' media. An admin's sweep lists objects with no row, rows with no object, and rows whose climb or set is gone; it deletes nothing.
- **Row thumbnails** read one list per set (`GET /sets/:id/media`), shared with the set photos through React Query, so a wall of 40 climbs makes one request.

## Steps

1. Migration `0045_setter_media.sql`; shared `setterMedia.ts`.
2. Worker `setter/media.ts`: status, upload (climb, set), lists (climb, set), delete, signed file with Range, sweep; `dropDeletedClimbMedia` called from `strip.ts` and `sets.ts`. Tests in `test/setter-media-*.test.ts` on the in-memory R2.
3. Web: `apiMedia.ts`, `media/downscale.ts`, `Thumb.tsx`, `CameraButton.tsx`, `ClimbMedia.tsx`, `SetPhotos.tsx`, `RowThumb.tsx`; seams test updated.
4. Local stack with `wrangler.local.jsonc` (gitignored) binding `SETTER_MEDIA` to local R2; click through at 390 px, desktop, dark; then without the binding. Screenshots in `docs/screenshots/setter-r3/media/`.

## Going live (the owner's, when they choose to pay for R2)

Enable R2 in the dashboard; `npx wrangler r2 bucket create vektclimb-assets` if beta video hasn't; add the commented `SETTER_MEDIA` entry to `r2_buckets` in `wrangler.jsonc`; remote migration 0045; `npm run deploy` from the repo root.

## Result (2026-12-07)

Built on `claude/setter-r3-media-2d159e` (the app's name for the plan's `claude/setter-r3-media`), from `claude/setter-r2-done` (a7485cb). Local commits only: nothing pushed, no PR, no remote migration.

- **Tests.** 22 worker route tests (`test/setter-media-routes.test.ts`, in-memory R2) and 10 web tests (`media/media.test.tsx`). Suites: shared 142, worker 1,360, web 977; three typechecks clean. One web run had a single failure that didn't repeat in four reruns; it couldn't be pinned to a test.
- **Browser check** (built-in browser, `wrangler dev` with local R2 via `wrangler.local.jsonc`, screenshots in `docs/screenshots/setter-r3/media/`): set photo with its uploading state; climb editor photo and a 20-second MP4 playing (0:06 of 0:20); entry sheet camera button, thumbnail with spinner, Done closing the sheet while the upload finished afterwards; the photo on the reopened climb; the 61-second refusal line; delete with confirm; row thumbnails at 390 px and desktop; dark at 390 px and desktop; binding removed: no camera button, no media sections, no media requests. Also: the full-screen viewer opening and closing (Escape), Select mode rows still aligned with thumbnails, a planned set showing a thumbnail on one row and an empty square on the not-set row, and the entry sheet's Photo button at desktop width. Desktop climb editor not captured.
- **Found and fixed in the check:** the status answer was cached for five minutes (beta's header), so removing the binding left photo buttons that answered 503. Status is now `no-store` on both sides, and a `media_off` answer turns the controls off.
- **Not checked:** a real phone. The file chooser was driven from a script (desktop Chrome's chooser stands in for the camera). The camera opening straight from the button and a HEIC photo need the owner's iPhone. HEIC decodes only in Safari; elsewhere it uploads as is.
- **The row thumbnail slot** sits inside the row's three-column grid. The thumbnail goes into an implicit column in front (`grid-column: span 1 / 1`), so `WallScreen.tsx` didn't need editing. Moving the slot out of the grid in a later pass of that file would be cleaner.
- **Not covered by clean-up:** `day.ts` hard-deletes untouched planned climbs and sets when a day plan is cleared. That file isn't this track's, so their media rows and objects stay; the sweep lists them under `rowsWithoutParent` but deletes nothing. A one-line `dropDeletedClimbMedia`-style call in `day.ts` (its owner's file) would close this. `setter_media` has no foreign key to climbs or sets, so that delete is never blocked (tested).
- **Deletes are soft for rows:** deleting media, a climb or a set marks `setter_media.deleted_at` and removes the object; the plan's "no row" is read as "no live row".
- **No feedback for a late failure:** if the entry sheet's upload fails after the sheet has closed, nothing says so; the photo just isn't on the climb.
- **STATUS.md** isn't updated here (shared file; the session that merges round 3 adds the row).
