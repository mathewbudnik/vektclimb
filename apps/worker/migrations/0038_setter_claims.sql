-- Setter app (round 2, stage 3): a setter claims a stretch of a wall and takes planned climbs into it.
ALTER TABLE `setter_climbs` ADD COLUMN `claimed_by` text;
--> statement-breakpoint
ALTER TABLE `setter_climbs` ADD COLUMN `claimed_at` integer;
--> statement-breakpoint
ALTER TABLE `setter_climbs` ADD COLUMN `stretch` integer;
--> statement-breakpoint
ALTER TABLE `setter_climbs` ADD COLUMN `pos` integer;
--> statement-breakpoint
-- One holder per stretch of a set; the primary key is what refuses a second claim.
CREATE TABLE `setter_stretches` (
	`set_id` text NOT NULL REFERENCES `setter_sets`(`id`),
	`n` integer NOT NULL,
	`staff_id` text NOT NULL,
	`claimed_at` integer NOT NULL,
	PRIMARY KEY (`set_id`, `n`)
);
--> statement-breakpoint
-- One climb per place in a stretch.
CREATE UNIQUE INDEX `setter_climbs_place_uq` ON `setter_climbs` (`set_id`, `stretch`, `pos`) WHERE `stretch` IS NOT NULL AND `deleted_at` IS NULL;
