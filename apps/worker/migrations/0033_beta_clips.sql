-- Beta videos: one short clip per climber per climb (the file lives in R2 under beta/<id>).
CREATE TABLE `beta_clips` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`climb_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`kind` text NOT NULL,
	`duration_ms` integer NOT NULL,
	`bytes` integer NOT NULL,
	`content_type` text NOT NULL,
	`has_poster` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `beta_clips_user_climb_idx` ON `beta_clips` (`user_id`,`climb_id`);
--> statement-breakpoint
CREATE INDEX `beta_clips_climb_idx` ON `beta_clips` (`climb_id`,`created_at`);
