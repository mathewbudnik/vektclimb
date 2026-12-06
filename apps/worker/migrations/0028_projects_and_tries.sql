-- Tries a player counted on a climb, one row per climb and gym-local day. Projects: climbs a player marked to work on.
CREATE TABLE `climb_tries` (
	`user_id` text NOT NULL,
	`climb_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`day` text NOT NULL,
	`tries` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `climb_id`, `day`)
);
--> statement-breakpoint
CREATE INDEX `climb_tries_user_gym_day_idx` ON `climb_tries` (`user_id`, `gym_id`, `day`);
--> statement-breakpoint
CREATE TABLE `projects` (
	`user_id` text NOT NULL,
	`climb_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `climb_id`)
);
--> statement-breakpoint
-- Tries counted on the climb before this send, kept so the send's try number survives later edits.
ALTER TABLE `ascents` ADD `tries_before` integer;
