-- S7: spray wall lists. One wall each. kind: personal (owner_id set) | official | circuit | benchmarks (one live per wall), checked in
-- the app as S3 checks status, so a new kind (a crew list, a comp set) needs no table rebuild.
-- Gym kinds carry created_by_staff (a setter_staff id, NULL for an app owner), never a player id. A deleted list keeps its row with the
-- text wiped; its items go. The id is made on the phone, so a replayed create is a no-op.
CREATE TABLE `spray_lists` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`wall_id` text NOT NULL,
	`kind` text NOT NULL,
	`owner_id` text,
	`created_by_staff` text,
	`name` text NOT NULL,
	`description` text,
	`color` text,
	`is_public` integer DEFAULT 0 NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	CHECK (`is_public` IN (0, 1))
);--> statement-breakpoint
CREATE INDEX `spray_lists_wall_idx` ON `spray_lists` (`wall_id`, `kind`, `position`) WHERE `deleted_at` IS NULL;--> statement-breakpoint
CREATE INDEX `spray_lists_owner_idx` ON `spray_lists` (`owner_id`, `wall_id`, `created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `spray_lists_bench_uq` ON `spray_lists` (`wall_id`) WHERE `kind` = 'benchmarks' AND `deleted_at` IS NULL;--> statement-breakpoint
-- A list's problems in order. Rows of deleted or hidden problems stay until removed; reads filter them per viewer.
CREATE TABLE `spray_list_items` (
	`list_id` text NOT NULL,
	`problem_id` text NOT NULL,
	`position` integer NOT NULL,
	`added_at` integer NOT NULL,
	PRIMARY KEY (`list_id`, `problem_id`)
);--> statement-breakpoint
CREATE INDEX `spray_list_items_order_idx` ON `spray_list_items` (`list_id`, `position`, `problem_id`);--> statement-breakpoint
CREATE INDEX `spray_list_items_problem_idx` ON `spray_list_items` (`problem_id`);--> statement-breakpoint
-- Saves ("Save" in the app). Not spray_problem_saves, which is S3's write ledger. Private: no count is ever shown.
CREATE TABLE `spray_bookmarks` (
	`user_id` text NOT NULL,
	`problem_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY (`user_id`, `problem_id`)
);--> statement-breakpoint
CREATE INDEX `spray_bookmarks_user_idx` ON `spray_bookmarks` (`user_id`, `created_at`);--> statement-breakpoint
CREATE INDEX `spray_bookmarks_problem_idx` ON `spray_bookmarks` (`problem_id`);
