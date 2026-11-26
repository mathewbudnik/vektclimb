CREATE TABLE `climb_scouts` (
	`id` text PRIMARY KEY NOT NULL,
	`climb_id` text NOT NULL,
	`user_id` text NOT NULL,
	`ascent_id` text NOT NULL,
	`grade_offset` integer,
	`styles_json` text DEFAULT '[]' NOT NULL,
	`at` integer NOT NULL,
	FOREIGN KEY (`climb_id`) REFERENCES `climbs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`ascent_id`) REFERENCES `ascents`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `climb_scouts_offset_ck` CHECK (`grade_offset` IS NULL OR `grade_offset` IN (-1, 0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `climb_scouts_climb_user_uq` ON `climb_scouts` (`climb_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `climb_scouts_user_idx` ON `climb_scouts` (`user_id`);--> statement-breakpoint
ALTER TABLE `climbs` ADD `consensus_grade` integer;--> statement-breakpoint
ALTER TABLE `climbs` ADD `consensus_styles_json` text;--> statement-breakpoint
ALTER TABLE `climbs` ADD `scout_locked_at` integer;
