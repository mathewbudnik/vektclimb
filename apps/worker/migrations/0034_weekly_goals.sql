-- Weekly goal (spec 2026-12-06 weekly goal and streak): one row per change of a climber's sessions-per-week goal, effective
-- from that Monday (gym-local, YYYY-MM-DD). `sessions` NULL means no goal from then on. The goal for a week is the row with the
-- greatest week_start at or before it. It goes with the player.
CREATE TABLE `weekly_goals` (
	`user_id` text NOT NULL REFERENCES `players`(`id`) ON DELETE CASCADE,
	`week_start` text NOT NULL,
	`sessions` integer CHECK (`sessions` IS NULL OR `sessions` BETWEEN 1 AND 7),
	`updated_at` integer NOT NULL,
	PRIMARY KEY (`user_id`, `week_start`)
);
