-- S1: spray walls (Stōkt-style), separate from Plastic `walls`: never synced, never in territory, XP or the league.
-- No player ids: created_by_staff is the setter_staff row, NULL for an app owner with no row at that gym.
-- Status (draft|published|retired) and the angle (0-70) are checked in the app, not here, so later states need no rebuild.
CREATE TABLE `spray_walls` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`name` text NOT NULL,
	`angle_deg` integer NOT NULL,
	`symmetric` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`current_photo_id` text,
	`created_by_staff` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`published_at` integer,
	`retired_at` integer
);--> statement-breakpoint
CREATE INDEX `spray_walls_gym_idx` ON `spray_walls` (`gym_id`, `status`);--> statement-breakpoint
CREATE UNIQUE INDEX `spray_walls_gym_name_uq` ON `spray_walls` (`gym_id`, lower(`name`)) WHERE `status` != 'retired';--> statement-breakpoint
-- One row per uploaded photo. version is NULL while a draft and set once at publish; a published row is never deleted.
CREATE TABLE `spray_wall_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`wall_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`version` integer,
	`blob_key` text NOT NULL,
	`content_type` text NOT NULL,
	`bytes` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`created_by_staff` text,
	`created_at` integer NOT NULL,
	`published_at` integer,
	`discarded_at` integer
);--> statement-breakpoint
CREATE UNIQUE INDEX `spray_wall_photos_version_uq` ON `spray_wall_photos` (`wall_id`, `version`) WHERE `version` IS NOT NULL;--> statement-breakpoint
CREATE INDEX `spray_wall_photos_wall_idx` ON `spray_wall_photos` (`wall_id`, `created_at`);--> statement-breakpoint
CREATE INDEX `spray_wall_photos_gym_idx` ON `spray_wall_photos` (`gym_id`, `created_at`);
