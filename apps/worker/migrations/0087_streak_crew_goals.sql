-- The territory game's streak and crew pages. Additive.
-- A paused week by its Monday: the streak waits for it. Kept once past, or the run would break on it.
CREATE TABLE `streak_pauses` (
  `user_id` text NOT NULL REFERENCES `players`(`id`),
  `week_start` text NOT NULL,
  `created_at` integer NOT NULL,
  PRIMARY KEY (`user_id`, `week_start`)
);
--> statement-breakpoint
-- A crew's goal for one month (YYYY-MM). `goal` follows the crew's size until the month starts, then stays.
CREATE TABLE `crew_goals` (
  `crew_id` text NOT NULL REFERENCES `crews`(`id`),
  `month` text NOT NULL,
  `pace` integer NOT NULL,
  `goal` integer NOT NULL,
  PRIMARY KEY (`crew_id`, `month`)
);
