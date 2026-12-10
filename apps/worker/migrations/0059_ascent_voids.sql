-- K6: deleting a send. `ascents` stays append-only (its client_id keeps a replayed log a no-op); a void row marks
-- the send as deleted and history readers skip it. No foreign key: the purge deletes ascent_voids before ascents.
CREATE TABLE `ascent_voids` (
	`ascent_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`client_id` text NOT NULL,
	`voided_at` integer NOT NULL
);--> statement-breakpoint
CREATE INDEX `ascent_voids_user_idx` ON `ascent_voids` (`user_id`,`voided_at`);--> statement-breakpoint
CREATE TRIGGER `ascent_voids_no_update` BEFORE UPDATE ON `ascent_voids` BEGIN SELECT RAISE(ABORT, 'ascent_voids is append-only'); END;--> statement-breakpoint
CREATE TRIGGER `ascent_voids_no_delete` BEFORE DELETE ON `ascent_voids`
  WHEN NOT EXISTS (SELECT 1 FROM `players` WHERE `id` = OLD.`user_id` AND `deleted_at` IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'ascent_voids is append-only'); END;
