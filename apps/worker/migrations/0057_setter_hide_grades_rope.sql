-- Plan PR 10 (climber view parity): hide grades on new climbs separately for boulders and ropes, as Plastic does.
-- hide_grades_days stays the boulder setting; ropes get their own, same meaning (0 = off, N = the first N days, -1 = never).
ALTER TABLE `setter_gyms` ADD `hide_grades_days_rope` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Every gym keeps what it had: its one setting now applies to ropes too.
UPDATE `setter_gyms` SET `hide_grades_days_rope` = `hide_grades_days`;
