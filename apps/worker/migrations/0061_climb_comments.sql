-- K8: comments on a climb, no send needed. Top-level only for now; `parent_id` is reserved for replies (K9).
-- A deleted comment keeps its row with `body` wiped and `deleted_at` set, so it still counts toward the hourly limit.
CREATE TABLE `climb_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`climb_id` text NOT NULL,
	`author_id` text NOT NULL,
	`parent_id` text,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`deleted_at` integer
);--> statement-breakpoint
CREATE INDEX `climb_comments_climb_idx` ON `climb_comments` (`climb_id`, `created_at`);--> statement-breakpoint
CREATE INDEX `climb_comments_author_idx` ON `climb_comments` (`author_id`, `created_at`);--> statement-breakpoint
CREATE INDEX `climb_comments_parent_idx` ON `climb_comments` (`parent_id`);
