-- The client ids of tries already counted, so a + Try or Undo replayed from the offline queue (its answer was lost)
-- counts once. One row per counted tap that carried an id. Additive.
CREATE TABLE `try_requests` (
	`user_id` text NOT NULL,
	`client_id` text NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `client_id`)
);
