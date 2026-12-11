-- K14: staff posts on a gym page. A deleted post keeps its row (body wiped) so the daily count holds.
-- staff_id is the poster's setter_staff row at that gym, NULL for an app owner with no row there.
CREATE TABLE `gym_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`author_id` text NOT NULL,
	`staff_id` text,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`deleted_at` integer
);--> statement-breakpoint
CREATE INDEX `gym_posts_gym_idx` ON `gym_posts` (`gym_id`, `created_at`);--> statement-breakpoint
CREATE INDEX `gym_posts_author_idx` ON `gym_posts` (`author_id`);
