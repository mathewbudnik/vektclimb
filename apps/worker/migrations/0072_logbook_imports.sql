-- K24: climbs a player logged before VEKT, imported from a CSV. They live apart from `ascents` on purpose:
-- no game, feed or push reader has a path to them.
CREATE TABLE `logbook_imports` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`rows_added` integer DEFAULT 0 NOT NULL,
	`rows_skipped` integer DEFAULT 0 NOT NULL,
	`removed_at` integer
);--> statement-breakpoint
CREATE INDEX `logbook_imports_user_idx` ON `logbook_imports` (`user_id`, `created_at`);--> statement-breakpoint
CREATE TABLE `imported_sends` (
	`id` text PRIMARY KEY NOT NULL,
	`import_id` text NOT NULL,
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`at` integer NOT NULL,
	`grade_label` text NOT NULL,
	`grade_numeric` integer NOT NULL CHECK (`grade_numeric` BETWEEN 0 AND 17),
	`flash` integer NOT NULL CHECK (`flash` IN (0, 1)),
	`stars` integer CHECK (`stars` BETWEEN 1 AND 5),
	`note` text CHECK (`note` IS NULL OR length(`note`) <= 500),
	`row_key` text NOT NULL,
	`created_at` integer NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX `imported_sends_key` ON `imported_sends` (`user_id`, `row_key`);--> statement-breakpoint
CREATE INDEX `imported_sends_user_at` ON `imported_sends` (`user_id`, `at`);--> statement-breakpoint
CREATE INDEX `imported_sends_import` ON `imported_sends` (`import_id`);
