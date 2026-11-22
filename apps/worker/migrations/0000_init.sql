CREATE TABLE `ascents` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`user_id` text NOT NULL,
	`climb_id` text NOT NULL,
	`set_id` text NOT NULL,
	`wall_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`source` text NOT NULL,
	`is_flash` integer DEFAULT false NOT NULL,
	`is_repeat` integer DEFAULT false NOT NULL,
	`tier_at_send` text NOT NULL,
	`logged_at` integer NOT NULL,
	`effective_at` integer NOT NULL,
	`geo_status` text NOT NULL,
	`geo_json` text,
	`hold_until` integer,
	`counts_for_territory` integer NOT NULL,
	`reason` text,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`climb_id`) REFERENCES `climbs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`set_id`) REFERENCES `sets`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`wall_id`) REFERENCES `walls`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ascents_client_id_unique` ON `ascents` (`client_id`);--> statement-breakpoint
CREATE INDEX `ascents_gym_set_idx` ON `ascents` (`gym_id`,`set_id`);--> statement-breakpoint
CREATE INDEX `ascents_user_idx` ON `ascents` (`user_id`,`effective_at`);--> statement-breakpoint
CREATE INDEX `ascents_climb_idx` ON `ascents` (`climb_id`);--> statement-breakpoint
CREATE TABLE `bank_events` (
	`id` text PRIMARY KEY NOT NULL,
	`set_id` text NOT NULL,
	`tier` text NOT NULL,
	`user_id` text NOT NULL,
	`xp` integer NOT NULL,
	`share` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`set_id`) REFERENCES `sets`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `bank_events_set_idx` ON `bank_events` (`set_id`);--> statement-breakpoint
CREATE INDEX `bank_events_user_idx` ON `bank_events` (`user_id`);--> statement-breakpoint
CREATE TABLE `banners` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`set_id` text NOT NULL,
	`tier` text NOT NULL,
	`is_champion` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`set_id`) REFERENCES `sets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `banners_user_idx` ON `banners` (`user_id`);--> statement-breakpoint
CREATE TABLE `climbs` (
	`id` text PRIMARY KEY NOT NULL,
	`set_id` text NOT NULL,
	`source_id` text,
	`spatial_index` integer NOT NULL,
	`pin_x` real NOT NULL,
	`pin_y` real NOT NULL,
	`grade_label` text NOT NULL,
	`grade_numeric` integer,
	`grade_source` text,
	`hold_color` text NOT NULL,
	`hold_color2` text,
	`set_at` integer,
	`style_tags_json` text DEFAULT '[]' NOT NULL,
	`is_feature` integer DEFAULT false NOT NULL,
	`fa_user_id` text,
	`fa_name` text,
	`fa_at` integer,
	`kaya_ascent_total` integer,
	FOREIGN KEY (`set_id`) REFERENCES `sets`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`fa_user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `climbs_set_idx` ON `climbs` (`set_id`);--> statement-breakpoint
CREATE INDEX `climbs_source_idx` ON `climbs` (`source_id`);--> statement-breakpoint
CREATE TABLE `crew_members` (
	`crew_id` text NOT NULL,
	`user_id` text NOT NULL,
	`joined_at` integer NOT NULL,
	PRIMARY KEY(`crew_id`, `user_id`),
	FOREIGN KEY (`crew_id`) REFERENCES `crews`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `crew_members_user_id_unique` ON `crew_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `crews` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`name` text NOT NULL,
	`invite_code` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `crews_invite_code_unique` ON `crews` (`invite_code`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`user_id` text,
	`gym_id` text,
	`props_json` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `events_name_idx` ON `events` (`name`,`created_at`);--> statement-breakpoint
CREATE TABLE `gyms` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`source_slug` text,
	`address` text,
	`timezone` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`open_hours_json` text NOT NULL,
	`config_json` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gyms_slug_unique` ON `gyms` (`slug`);--> statement-breakpoint
CREATE TABLE `kaya_links` (
	`user_id` text PRIMARY KEY NOT NULL,
	`kaya_username` text NOT NULL,
	`kaya_user_id` text,
	`linked_at` integer,
	`last_seen_ascent_id` text,
	`status` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `player_tiers` (
	`user_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`tier` text NOT NULL,
	`provisional` integer DEFAULT true NOT NULL,
	`promoted_at` integer,
	PRIMARY KEY(`user_id`, `gym_id`),
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `players` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`birth_year` integer,
	`is_demo` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reactions_uq` ON `reactions` (`user_id`,`target_type`,`target_id`,`kind`);--> statement-breakpoint
CREATE TABLE `regions` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`name` text NOT NULL,
	`wall_ids_json` text NOT NULL,
	`override` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `regions_gym_idx` ON `regions` (`gym_id`);--> statement-breakpoint
CREATE TABLE `sets` (
	`id` text PRIMARY KEY NOT NULL,
	`wall_id` text NOT NULL,
	`source_set_id` text,
	`source_set_date` integer,
	`status` text NOT NULL,
	`fresh_target` integer,
	`fresh_progress` integer DEFAULT 0 NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`wall_id`) REFERENCES `walls`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `sets_wall_idx` ON `sets` (`wall_id`,`status`);--> statement-breakpoint
CREATE TABLE `sync_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`started_at` integer NOT NULL,
	`ok` integer NOT NULL,
	`summary_json` text,
	`blob_key` text
);
--> statement-breakpoint
CREATE TABLE `walls` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`source_id` text,
	`name` text NOT NULL,
	`kind` text DEFAULT 'boulder' NOT NULL,
	`polyline_json` text NOT NULL,
	`label_at_json` text,
	`iso_geometry_json` text NOT NULL,
	`region_id` text,
	`display_order` integer NOT NULL,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`region_id`) REFERENCES `regions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `walls_gym_source_uq` ON `walls` (`gym_id`,`source_id`);--> statement-breakpoint
CREATE TABLE `xp_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`xp` integer NOT NULL,
	`kind` text NOT NULL,
	`ref_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `xp_ledger_user_idx` ON `xp_ledger` (`user_id`);