-- S3: spray wall problems. Any signed-in climber sets one on a published wall's current photo. A problem belongs to that photo
-- (spray_wall_photos.id), so a new photo (S6) leaves it on the one it was set on. setter_id is a players.id, NULL after the purge
-- (the problem stays, anonymous). status (draft|published, later more) is checked in the app. Rows are soft-deleted.
CREATE TABLE `spray_problems` (
	`id` text PRIMARY KEY NOT NULL,
	`wall_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`photo_id` text NOT NULL,
	`setter_id` text,
	`name` text NOT NULL,
	`grade` integer,
	`foot_rule` text NOT NULL,
	`foot_rule_text` text,
	`description` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`version` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`published_at` integer,
	`deleted_at` integer,
	`hidden_at` integer,
	`hidden_by_staff` text
);--> statement-breakpoint
CREATE INDEX `spray_problems_photo_idx` ON `spray_problems` (`photo_id`, `status`, `deleted_at`, `published_at`);--> statement-breakpoint
CREATE INDEX `spray_problems_setter_idx` ON `spray_problems` (`setter_id`, `wall_id`, `status`);--> statement-breakpoint
CREATE INDEX `spray_problems_wall_idx` ON `spray_problems` (`wall_id`, `published_at`);--> statement-breakpoint
-- One row per hold a problem uses, one role each (start|hand|foot|finish, checked in the app). hold_id is a spray_holds.id,
-- never hard-deleted, so a removed hold still draws (marked gone).
CREATE TABLE `spray_problem_holds` (
	`problem_id` text NOT NULL,
	`hold_id` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY (`problem_id`, `hold_id`)
);--> statement-breakpoint
CREATE INDEX `spray_problem_holds_hold_idx` ON `spray_problem_holds` (`hold_id`);--> statement-breakpoint
-- One row per create, edit, delete or hide: the rate limits, the token each write's later statements are guarded on, and
-- the player's history (purged with them via OWN_TABLES).
CREATE TABLE `spray_problem_saves` (
	`id` text PRIMARY KEY NOT NULL,
	`problem_id` text NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL
);--> statement-breakpoint
CREATE INDEX `spray_problem_saves_user_idx` ON `spray_problem_saves` (`user_id`, `kind`, `created_at`);--> statement-breakpoint
CREATE INDEX `spray_problem_saves_user_time_idx` ON `spray_problem_saves` (`user_id`, `created_at`);
