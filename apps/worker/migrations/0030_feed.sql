-- The Feed (replaces the Crew tab). Posts are derived from climbing, never stored; only who follows whom and which sessions a climber keeps private are.
CREATE TABLE `follows` (
	`follower_id` text NOT NULL,
	`followee_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`follower_id`, `followee_id`)
);
--> statement-breakpoint
CREATE INDEX `follows_followee_idx` ON `follows` (`followee_id`);
--> statement-breakpoint
CREATE TABLE `session_privacy` (
	`user_id` text NOT NULL,
	`gym_slug` text NOT NULL,
	`day` text NOT NULL,
	`private` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `gym_slug`, `day`)
);
--> statement-breakpoint
CREATE INDEX `ascents_gym_logged_idx` ON `ascents` (`gym_id`,`logged_at`);
--> statement-breakpoint
CREATE TABLE `session_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`gym_slug` text NOT NULL,
	`day` text NOT NULL,
	`author_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `session_comments_session_idx` ON `session_comments` (`owner_id`,`gym_slug`,`day`,`created_at`);
--> statement-breakpoint
CREATE INDEX `session_comments_author_idx` ON `session_comments` (`author_id`,`created_at`);
