-- Setter round 3, track A (gym admin): a shown name and retirement per wall, the gym's address, deleted sets.
-- label: the name the setter app shows (null = walls.name, which the Plastic sync and wallNames.ts key on).
ALTER TABLE `setter_walls` ADD `label` text;
--> statement-breakpoint
-- retired_at: the wall is out of use (it leaves What's due, Plan, Calendar, Targets); null = in use. It can come back.
ALTER TABLE `setter_walls` ADD `retired_at` integer;
--> statement-breakpoint
ALTER TABLE `setter_gyms` ADD `address` text;
--> statement-breakpoint
-- deleted_at: a set an admin deleted (put up by mistake). It is past and hidden from the wall's past list and reports.
ALTER TABLE `setter_sets` ADD `deleted_at` integer;
--> statement-breakpoint
-- A batch's own abort: inserting a non-zero count fails the CHECK and rolls the whole batch back. Always empty.
CREATE TABLE `setter_guard` (
	`n` integer NOT NULL CHECK (`n` = 0)
);
