-- K15: the tick that first saw a live set complete and dated on its publish day. Never updated; pins its push hour. No player ids. No foreign key: the seed-only snapshot reseed deletes sets.
CREATE TABLE `new_set_ready` (
	`set_id` text PRIMARY KEY NOT NULL,
	`ready_at` integer NOT NULL
);
