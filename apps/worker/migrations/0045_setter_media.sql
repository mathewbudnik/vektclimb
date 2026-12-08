-- Setter app (round 3, track M): photos and video of climbs and sets, stored in R2 under setter/<gym>/<kind>/<id>.<ext>.
CREATE TABLE `setter_media` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`climb_id` text, -- no foreign key: clearing a day plan hard-deletes planned climbs and sets, and a media row must not block that
	`set_id` text,
	`kind` text NOT NULL CHECK (`kind` IN ('climb_photo', 'climb_video', 'set_photo')),
	`key` text NOT NULL,
	`content_type` text NOT NULL,
	`bytes` integer NOT NULL,
	`width` integer,
	`height` integer,
	`duration_s` real,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `setter_media_climb_idx` ON `setter_media` (`climb_id`, `deleted_at`);
--> statement-breakpoint
CREATE INDEX `setter_media_set_idx` ON `setter_media` (`set_id`, `deleted_at`);
--> statement-breakpoint
CREATE INDEX `setter_media_gym_idx` ON `setter_media` (`gym_id`, `deleted_at`);
