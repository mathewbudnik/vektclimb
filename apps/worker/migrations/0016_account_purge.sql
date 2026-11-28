-- Account deletion (C1 safety and privacy): 30 days after a player deletes their account, the nightly
-- purge removes their rows. The ledgers stay append-only for everyone else: a delete (or, on
-- layer_events, nulling a player id) is allowed only for a player whose deleted_at is set.
DROP TRIGGER `xp_ledger_no_delete`;--> statement-breakpoint
CREATE TRIGGER `xp_ledger_no_delete` BEFORE DELETE ON `xp_ledger`
  WHEN NOT EXISTS (SELECT 1 FROM `players` WHERE `id` = OLD.`user_id` AND `deleted_at` IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'xp_ledger is append-only'); END;--> statement-breakpoint
DROP TRIGGER `bank_events_no_delete`;--> statement-breakpoint
CREATE TRIGGER `bank_events_no_delete` BEFORE DELETE ON `bank_events`
  WHEN NOT EXISTS (SELECT 1 FROM `players` WHERE `id` = OLD.`user_id` AND `deleted_at` IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'bank_events is append-only'); END;--> statement-breakpoint
DROP TRIGGER `ascents_no_delete`;--> statement-breakpoint
CREATE TRIGGER `ascents_no_delete` BEFORE DELETE ON `ascents`
  WHEN NOT EXISTS (SELECT 1 FROM `players` WHERE `id` = OLD.`user_id` AND `deleted_at` IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'ascents is append-only'); END;--> statement-breakpoint
-- layer_events keeps the gym's history with the purged player's ids nulled, so user_id becomes nullable.
CREATE TABLE `__new_layer_events` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`layer_key` text NOT NULL,
	`unit` text NOT NULL,
	`unit_kind` text NOT NULL,
	`tier` text NOT NULL,
	`type` text NOT NULL,
	`user_id` text,
	`prev_user_id` text,
	`at` integer NOT NULL,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO `__new_layer_events` (`id`, `gym_id`, `layer_key`, `unit`, `unit_kind`, `tier`, `type`, `user_id`, `prev_user_id`, `at`)
  SELECT `id`, `gym_id`, `layer_key`, `unit`, `unit_kind`, `tier`, `type`, `user_id`, `prev_user_id`, `at` FROM `layer_events`;--> statement-breakpoint
DROP TABLE `layer_events`;--> statement-breakpoint
ALTER TABLE `__new_layer_events` RENAME TO `layer_events`;--> statement-breakpoint
CREATE INDEX `layer_events_user_idx` ON `layer_events` (`user_id`,`at`);--> statement-breakpoint
CREATE INDEX `layer_events_gym_idx` ON `layer_events` (`gym_id`,`at`);--> statement-breakpoint
CREATE TRIGGER `layer_events_no_delete` BEFORE DELETE ON `layer_events` BEGIN SELECT RAISE(ABORT, 'layer_events is append-only'); END;--> statement-breakpoint
CREATE TRIGGER `layer_events_no_update` BEFORE UPDATE ON `layer_events`
  WHEN NOT (
    NEW.`id` IS OLD.`id` AND NEW.`gym_id` IS OLD.`gym_id` AND NEW.`layer_key` IS OLD.`layer_key` AND NEW.`unit` IS OLD.`unit`
    AND NEW.`unit_kind` IS OLD.`unit_kind` AND NEW.`tier` IS OLD.`tier` AND NEW.`type` IS OLD.`type` AND NEW.`at` IS OLD.`at`
    AND (NEW.`user_id` IS OLD.`user_id`
      OR (NEW.`user_id` IS NULL AND EXISTS (SELECT 1 FROM `players` WHERE `id` = OLD.`user_id` AND `deleted_at` IS NOT NULL)))
    AND (NEW.`prev_user_id` IS OLD.`prev_user_id`
      OR (NEW.`prev_user_id` IS NULL AND EXISTS (SELECT 1 FROM `players` WHERE `id` = OLD.`prev_user_id` AND `deleted_at` IS NOT NULL)))
  )
  BEGIN SELECT RAISE(ABORT, 'layer_events is append-only'); END;--> statement-breakpoint
-- Finished league weeks keep a purged player's row (shown as "A climber"), so user_id no longer references players.
CREATE TABLE `__new_league_members` (
	`gym_id` text NOT NULL,
	`week_start` integer NOT NULL,
	`user_id` text NOT NULL,
	`floor` integer NOT NULL,
	`group_no` integer NOT NULL,
	`result` text,
	`final_rank` integer,
	`final_veks` integer,
	`seen_at` integer,
	PRIMARY KEY(`gym_id`, `week_start`, `user_id`),
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO `__new_league_members` (`gym_id`, `week_start`, `user_id`, `floor`, `group_no`, `result`, `final_rank`, `final_veks`, `seen_at`)
  SELECT `gym_id`, `week_start`, `user_id`, `floor`, `group_no`, `result`, `final_rank`, `final_veks`, `seen_at` FROM `league_members`;--> statement-breakpoint
DROP TABLE `league_members`;--> statement-breakpoint
ALTER TABLE `__new_league_members` RENAME TO `league_members`;--> statement-breakpoint
CREATE INDEX `league_members_group_idx` ON `league_members` (`gym_id`,`week_start`,`floor`,`group_no`);--> statement-breakpoint
CREATE INDEX `league_members_user_idx` ON `league_members` (`user_id`,`week_start`);
