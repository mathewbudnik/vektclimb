-- Setter app (round 2): per-wall settings. rotation_weeks null = the gym's stale_weeks, 0 = no rotation.
CREATE TABLE `setter_walls` (
	`wall_id` text PRIMARY KEY NOT NULL REFERENCES `walls`(`id`),
	`rotation_weeks` integer,
	`stretch_size` integer DEFAULT 4 NOT NULL,
	`grade_targets_json` text
);
