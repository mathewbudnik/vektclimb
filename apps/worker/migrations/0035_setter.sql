-- Setter app (round 1): VEKT's own setting tool. These tables own the setter side; the climber map keeps
-- reading sets/climbs, which "Set wall now" writes through the set lifecycle. Spec 2026-12-06-setter-round1-design.md.

-- A gym run in VEKT instead of Plastic: the Plastic sync skips it.
CREATE TABLE `setter_gyms` (
	`gym_id` text PRIMARY KEY NOT NULL REFERENCES `gyms`(`id`),
	`run_by_vekt` integer DEFAULT 0 NOT NULL,
	`adopted_at` integer,
	`stale_weeks` integer DEFAULT 8 NOT NULL
);
--> statement-breakpoint
-- Who may use the setter app at a gym. Added by email; user_id is filled on their first sign-in.
CREATE TABLE `setter_staff` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`email` text NOT NULL,
	`user_id` text,
	`name` text NOT NULL,
	`role` text NOT NULL CHECK (`role` IN ('admin', 'setter')),
	`added_by` text,
	`added_at` integer NOT NULL,
	`removed_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `setter_staff_gym_email_uq` ON `setter_staff` (`gym_id`, `email`);
--> statement-breakpoint
CREATE INDEX `setter_staff_email_idx` ON `setter_staff` (`email`);
--> statement-breakpoint
-- A gym's hold colours, each with the grade range it covers (Plastic's circuits).
CREATE TABLE `setter_colors` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`name` text NOT NULL,
	`hex` text NOT NULL,
	`hex2` text,
	`grade_start` integer,
	`grade_end` integer,
	`sort` integer DEFAULT 0 NOT NULL,
	`retired_at` integer
);
--> statement-breakpoint
CREATE INDEX `setter_colors_gym_idx` ON `setter_colors` (`gym_id`);
--> statement-breakpoint
-- One setting of one wall: pending (planned), current (published), past.
CREATE TABLE `setter_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`wall_id` text NOT NULL REFERENCES `walls`(`id`),
	`name` text NOT NULL,
	`set_date` integer NOT NULL,
	`notes` text,
	`status` text NOT NULL CHECK (`status` IN ('pending', 'current', 'past')),
	`live_set_id` text REFERENCES `sets`(`id`),
	`created_by` text,
	`created_at` integer NOT NULL,
	`published_at` integer,
	`ended_at` integer
);
--> statement-breakpoint
CREATE INDEX `setter_sets_wall_idx` ON `setter_sets` (`wall_id`, `status`);
--> statement-breakpoint
CREATE INDEX `setter_sets_gym_date_idx` ON `setter_sets` (`gym_id`, `set_date`);
--> statement-breakpoint
-- A climb as setters see it. live_climb_id is its climbs row once it is on the climber map.
CREATE TABLE `setter_climbs` (
	`id` text PRIMARY KEY NOT NULL,
	`set_id` text NOT NULL REFERENCES `setter_sets`(`id`),
	`wall_id` text NOT NULL REFERENCES `walls`(`id`),
	`color_id` text REFERENCES `setter_colors`(`id`),
	`grade` integer,
	`status` integer DEFAULT 1 NOT NULL CHECK (`status` BETWEEN 1 AND 7),
	`setter_ids_json` text DEFAULT '[]' NOT NULL,
	`tags_json` text DEFAULT '[]' NOT NULL,
	`risk` integer DEFAULT 0 NOT NULL,
	`intensity` integer DEFAULT 0 NOT NULL,
	`complexity` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`name` text,
	`gem` integer DEFAULT 0 NOT NULL,
	`benchmark` integer DEFAULT 0 NOT NULL,
	`points` integer,
	`pin_x` real,
	`pin_y` real,
	`date_set` integer,
	`live_climb_id` text REFERENCES `climbs`(`id`),
	`stripped_at` integer,
	`deleted_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `setter_climbs_set_idx` ON `setter_climbs` (`set_id`);
--> statement-breakpoint
CREATE INDEX `setter_climbs_live_idx` ON `setter_climbs` (`live_climb_id`);
