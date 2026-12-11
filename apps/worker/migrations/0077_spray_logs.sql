-- S5: one row per log of a spray problem: a send, a flash, or an attempt (a day's tries with no send). Never in `ascents` and never
-- in the game. client_id is made on the phone, so a replay is a no-op. user_id is a players.id (purged via OWN_TABLES). `day` is the
-- gym-local day the climb happened, `at` its time, `logged_at` when it arrived. An undo sets voided_at; the row stays for the replay check.
CREATE TABLE `spray_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`user_id` text NOT NULL,
	`problem_id` text NOT NULL,
	`wall_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`result` text NOT NULL,
	`tries` integer,
	`day` text NOT NULL,
	`at` integer NOT NULL,
	`logged_at` integer NOT NULL,
	`note` text,
	`updated_at` integer NOT NULL,
	`voided_at` integer,
	CHECK (`result` IN ('flash', 'send', 'attempt')),
	CHECK (`tries` IS NULL OR `tries` BETWEEN 1 AND 99),
	CHECK (`note` IS NULL OR length(`note`) <= 500)
);--> statement-breakpoint
CREATE UNIQUE INDEX `spray_logs_client_uq` ON `spray_logs` (`client_id`);--> statement-breakpoint
CREATE INDEX `spray_logs_user_at_idx` ON `spray_logs` (`user_id`, `at`);--> statement-breakpoint
CREATE INDEX `spray_logs_user_problem_idx` ON `spray_logs` (`user_id`, `problem_id`, `at`);--> statement-breakpoint
CREATE INDEX `spray_logs_problem_user_idx` ON `spray_logs` (`problem_id`, `user_id`) WHERE `voided_at` IS NULL AND `result` != 'attempt';--> statement-breakpoint
CREATE INDEX `spray_logs_problem_at_idx` ON `spray_logs` (`problem_id`, `at` DESC, `id` DESC) WHERE `voided_at` IS NULL AND `result` != 'attempt';--> statement-breakpoint
CREATE INDEX `spray_logs_gym_logged_idx` ON `spray_logs` (`gym_id`, `logged_at`);--> statement-breakpoint
-- S5: likes and crowd-grade votes, one row per player and problem. A vote counts only while its player has a live send of the problem.
CREATE TABLE `spray_likes` (
	`user_id` text NOT NULL,
	`problem_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY (`user_id`, `problem_id`)
);--> statement-breakpoint
CREATE INDEX `spray_likes_problem_idx` ON `spray_likes` (`problem_id`);--> statement-breakpoint
CREATE TABLE `spray_votes` (
	`user_id` text NOT NULL,
	`problem_id` text NOT NULL,
	`grade` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY (`user_id`, `problem_id`),
	CHECK (`grade` BETWEEN 0 AND 17)
);--> statement-breakpoint
CREATE INDEX `spray_votes_problem_idx` ON `spray_votes` (`problem_id`, `grade`);--> statement-breakpoint
-- S5: comments on a problem. The id is made on the phone. A deleted comment keeps its row with the body wiped.
CREATE TABLE `spray_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`problem_id` text NOT NULL,
	`author_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`edited_at` integer,
	`deleted_at` integer
);--> statement-breakpoint
CREATE INDEX `spray_comments_problem_idx` ON `spray_comments` (`problem_id`, `created_at`);--> statement-breakpoint
CREATE INDEX `spray_comments_author_idx` ON `spray_comments` (`author_id`, `created_at`);--> statement-breakpoint
-- S5: the setter's grade over time (the problem's grade history). Seeded from every published problem.
CREATE TABLE `spray_grade_history` (
	`problem_id` text NOT NULL,
	`grade` integer,
	`at` integer NOT NULL,
	PRIMARY KEY (`problem_id`, `at`)
);--> statement-breakpoint
INSERT INTO `spray_grade_history` (`problem_id`, `grade`, `at`)
	SELECT `id`, `grade`, `published_at` FROM `spray_problems` WHERE `status` = 'published' AND `published_at` IS NOT NULL;--> statement-breakpoint
-- S5: one row per counted write (log, log_edit, like, vote, comment, comment_edit): the hourly limits and each write's gate token.
CREATE TABLE `spray_acts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL
);--> statement-breakpoint
CREATE INDEX `spray_acts_user_idx` ON `spray_acts` (`user_id`, `kind`, `created_at`);--> statement-breakpoint
-- S5: the last log or comment on a problem, for the Recent activity sort. NULL reads as published_at.
ALTER TABLE `spray_problems` ADD COLUMN `activity_at` integer;--> statement-breakpoint
CREATE INDEX `spray_problems_browse_activity` ON `spray_problems` (`photo_id`, ifnull(`activity_at`, `published_at`) DESC, `id` DESC) WHERE `status` = 'published' AND `deleted_at` IS NULL;
