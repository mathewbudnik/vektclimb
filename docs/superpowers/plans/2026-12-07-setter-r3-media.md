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
- **Clean-up.** Delete marks the row and removes the object. Deleting a climb (`strip.ts`) and publishing only the finished climbs (`sets.ts`, which deletes the rest) remove those climbs' media. An admin's sweep lists objects with no row and rows with no object; it deletes nothing.
- **Row thumbnails** read one list per set (`GET /sets/:id/media`), shared with the set photos through React Query, so a wall of 40 climbs makes one request.

## Steps

1. Migration `0045_setter_media.sql`; shared `setterMedia.ts`.
2. Worker `setter/media.ts`: status, upload (climb, set), lists (climb, set), delete, signed file with Range, sweep; `deleteClimbMedia` called from `strip.ts` and `sets.ts`. Tests in `test/setter-media-*.test.ts` on the in-memory R2.
3. Web: `apiMedia.ts`, `media/downscale.ts`, `Thumb.tsx`, `CameraButton.tsx`, `ClimbMedia.tsx`, `SetPhotos.tsx`, `RowThumb.tsx`; seams test updated.
4. Local stack with `wrangler.local.jsonc` (gitignored) binding `SETTER_MEDIA` to local R2; click through at 390 px, desktop, dark; then without the binding. Screenshots in `docs/screenshots/setter-r3/media/`.

## Going live (the owner's, when they choose to pay for R2)

Enable R2 in the dashboard; `npx wrangler r2 bucket create vektclimb-assets` if beta video hasn't; uncomment the `SETTER_MEDIA` line in `wrangler.jsonc`; remote migration 0045; `npm run deploy` from the repo root.
