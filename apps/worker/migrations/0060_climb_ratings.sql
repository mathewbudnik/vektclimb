-- K7: stars and an open grade vote. One row per player and climb, either part nullable. A row is editable and
-- deletable (no triggers). It goes dormant while the player's send is deleted (K6): readers join ascents with NOT_VOID.
CREATE TABLE `climb_ratings` (
	`user_id` text NOT NULL,
	`climb_id` text NOT NULL,
	`stars` integer CHECK (`stars` BETWEEN 1 AND 5),
	`grade_vote` integer CHECK (`grade_vote` IN (-1, 0, 1)),
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY (`user_id`, `climb_id`)
);--> statement-breakpoint
CREATE INDEX `climb_ratings_climb_idx` ON `climb_ratings` (`climb_id`);--> statement-breakpoint
CREATE INDEX `climb_ratings_user_idx` ON `climb_ratings` (`user_id`, `updated_at`);
