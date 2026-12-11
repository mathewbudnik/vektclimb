-- K21: climbers follow gyms; a followed gym's new sets push like the home gym's.
CREATE TABLE `gym_follows` (
	`user_id` text NOT NULL REFERENCES `players`(`id`),
	`gym_slug` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY (`user_id`, `gym_slug`)
);
