-- One row per player and climb: the terrain, hold and movement skill they tagged after a send. Last write wins.
CREATE TABLE `climb_tags` (
	`user_id` text NOT NULL,
	`climb_id` text NOT NULL,
	`terrain` text,
	`hold` text,
	`movement` text,
	`at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `climb_id`)
);
--> statement-breakpoint
CREATE INDEX `climb_tags_climb_idx` ON `climb_tags` (`climb_id`);
