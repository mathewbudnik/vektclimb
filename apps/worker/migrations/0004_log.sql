CREATE TABLE `log_requests` (
	`user_id` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `log_requests_user_idx` ON `log_requests` (`user_id`,`at`);--> statement-breakpoint
CREATE INDEX `ascents_user_logged_idx` ON `ascents` (`user_id`,`logged_at`);