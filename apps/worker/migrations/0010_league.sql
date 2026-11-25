CREATE TABLE `league_members` (
	`gym_id` text NOT NULL,
	`week_start` integer NOT NULL,
	`user_id` text NOT NULL,
	`floor` integer NOT NULL,
	`group_no` integer NOT NULL,
	`result` text,
	`final_rank` integer,
	`final_veks` integer,
	`seen_at` integer,
	PRIMARY KEY(`gym_id`, `week_start`, `user_id`),
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `league_members_group_idx` ON `league_members` (`gym_id`,`week_start`,`floor`,`group_no`);--> statement-breakpoint
CREATE INDEX `league_members_user_idx` ON `league_members` (`user_id`,`week_start`);--> statement-breakpoint
CREATE INDEX `xp_ledger_gym_time_idx` ON `xp_ledger` (`gym_id`,`created_at`);
