CREATE TABLE `player_grades` (
	`user_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`seen_consistent` integer,
	`seen_hardest` integer,
	`seen_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `gym_id`),
	FOREIGN KEY (`user_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);
