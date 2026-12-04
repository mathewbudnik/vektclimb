-- Game characters: computer-run rivals, always labelled. Their sends live apart from `ascents` (append-only, feeds first
-- ascents, grade badges and send counts); only GymRoom reads this table, when it scores.
ALTER TABLE `players` ADD `is_character` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE TABLE `character_sends` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`wall_id` text NOT NULL,
	`set_id` text NOT NULL,
	`climb_id` text NOT NULL,
	`tier` text NOT NULL,
	`effective_at` integer NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE INDEX `character_sends_gym_idx` ON `character_sends` (`gym_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `character_sends_unique` ON `character_sends` (`character_id`, `climb_id`, `set_id`);
