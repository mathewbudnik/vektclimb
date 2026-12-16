-- Each setter's own colour on the map board (owner 2026-12-15): an index into the app's setter tones, assigned once per
-- setter and kept. Existing staff are numbered per gym in the order they were added, removed staff included, so nobody's
-- colour moves when someone leaves; a new setter takes the next number.
ALTER TABLE `setter_staff` ADD COLUMN `mark` integer;
--> statement-breakpoint
UPDATE `setter_staff` SET `mark` = (
  SELECT count(*) FROM `setter_staff` s2
  WHERE s2.`gym_id` = `setter_staff`.`gym_id` AND (s2.`added_at` < `setter_staff`.`added_at` OR (s2.`added_at` = `setter_staff`.`added_at` AND s2.`id` < `setter_staff`.`id`))
);
