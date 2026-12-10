-- K13: CSV downloads per player, counted for an hourly limit. Additive; apply remotely before deploying the worker.
CREATE TABLE `export_requests` (
	`user_id` text NOT NULL,
	`at` integer NOT NULL
);--> statement-breakpoint
CREATE INDEX `export_requests_user_idx` ON `export_requests` (`user_id`,`at`);
