-- S2: spray wall holds. A hold belongs to one published photo (spray_wall_photos.id), never to a wall, so a reset (S6) keeps
-- old problems on the old photo's holds. Points are JSON [[x,y],...] in 0..1 of that photo, 4 decimals. A deleted hold keeps
-- its row (removed_at) so problem references (S3) and the heatmap (S10) always resolve. No player ids.
CREATE TABLE `spray_holds` (
	`id` text PRIMARY KEY NOT NULL,
	`photo_id` text NOT NULL,
	`wall_id` text NOT NULL,
	`points` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`removed_at` integer
);--> statement-breakpoint
CREATE INDEX `spray_holds_photo_idx` ON `spray_holds` (`photo_id`, `removed_at`);--> statement-breakpoint
-- One row per save: the hourly limit, the token every statement of a save is guarded on, and who changed the holds (staff id or NULL for an owner).
CREATE TABLE `spray_hold_saves` (
	`id` text PRIMARY KEY NOT NULL,
	`photo_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`version` integer NOT NULL,
	`hold_count` integer NOT NULL,
	`created_by_staff` text,
	`created_at` integer NOT NULL
);--> statement-breakpoint
CREATE INDEX `spray_hold_saves_gym_idx` ON `spray_hold_saves` (`gym_id`, `created_at`);--> statement-breakpoint
CREATE INDEX `spray_hold_saves_photo_idx` ON `spray_hold_saves` (`photo_id`, `created_at`);--> statement-breakpoint
ALTER TABLE `spray_wall_photos` ADD COLUMN `holds_version` integer DEFAULT 0 NOT NULL;
