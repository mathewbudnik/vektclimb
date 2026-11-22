CREATE TABLE `seed_guard` (
	`ascents` integer NOT NULL,
	CONSTRAINT "seed_only_no_ascents" CHECK(ascents = 0)
);
--> statement-breakpoint
-- D1 ignores foreign_keys=OFF, so this uses defer_foreign_keys. The players rebuild (to CAST the
-- created_at default) needs players to have no referencing rows; true when applied (pre-launch).
PRAGMA defer_foreign_keys = on;--> statement-breakpoint
CREATE TABLE `__new_events` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`user_id` text,
	`gym_id` text,
	`props_json` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_events`("id", "name", "user_id", "gym_id", "props_json", "created_at") SELECT "id", "name", "user_id", "gym_id", "props_json", "created_at" FROM `events`;--> statement-breakpoint
DROP TABLE `events`;--> statement-breakpoint
ALTER TABLE `__new_events` RENAME TO `events`;--> statement-breakpoint
CREATE INDEX `events_name_idx` ON `events` (`name`,`created_at`);--> statement-breakpoint
CREATE TABLE `__new_players` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`birth_year` integer,
	`is_demo` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_players`("id", "display_name", "birth_year", "is_demo", "created_at") SELECT "id", "display_name", "birth_year", "is_demo", "created_at" FROM `players`;--> statement-breakpoint
DROP TABLE `players`;--> statement-breakpoint
ALTER TABLE `__new_players` RENAME TO `players`;--> statement-breakpoint
ALTER TABLE `climbs` ADD `removed_at` integer;--> statement-breakpoint
CREATE INDEX `ascents_set_user_idx` ON `ascents` (`set_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `__new_reactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "reactions_kind_check" CHECK(kind IN ('SEND', 'BURL', 'CLEAN', 'RESPECT'))
);
--> statement-breakpoint
INSERT INTO `__new_reactions`("id", "user_id", "target_type", "target_id", "kind", "created_at") SELECT "id", "user_id", "target_type", "target_id", "kind", "created_at" FROM `reactions`;--> statement-breakpoint
DROP TABLE `reactions`;--> statement-breakpoint
ALTER TABLE `__new_reactions` RENAME TO `reactions`;--> statement-breakpoint
CREATE UNIQUE INDEX `reactions_uq` ON `reactions` (`user_id`,`target_type`,`target_id`,`kind`);--> statement-breakpoint
CREATE INDEX `reactions_target_idx` ON `reactions` (`target_type`,`target_id`);