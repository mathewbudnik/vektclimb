-- One row per player, gym and local calendar day they were at the gym while it was open. No coordinates.
CREATE TABLE `visits` (
	`user_id` text NOT NULL,
	`gym_id` text NOT NULL,
	`local_day` text NOT NULL,
	`first_seen` integer NOT NULL,
	`last_seen` integer NOT NULL,
	PRIMARY KEY(`user_id`, `gym_id`, `local_day`)
);
