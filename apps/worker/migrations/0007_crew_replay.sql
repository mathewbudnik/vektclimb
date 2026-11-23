CREATE TABLE `crew_attempts` (
	`user_id` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `crew_attempts_user_idx` ON `crew_attempts` (`user_id`,`at`);--> statement-breakpoint
CREATE TABLE `layer_events` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`layer_key` text NOT NULL,
	`unit` text NOT NULL,
	`unit_kind` text NOT NULL,
	`tier` text NOT NULL,
	`type` text NOT NULL,
	`user_id` text NOT NULL,
	`prev_user_id` text,
	`at` integer NOT NULL,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `layer_events_user_idx` ON `layer_events` (`user_id`,`at`);--> statement-breakpoint
CREATE INDEX `layer_events_gym_idx` ON `layer_events` (`gym_id`,`at`);
--> statement-breakpoint
CREATE TRIGGER `layer_events_no_update` BEFORE UPDATE ON `layer_events` BEGIN SELECT RAISE(ABORT, 'layer_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `layer_events_no_delete` BEFORE DELETE ON `layer_events` BEGIN SELECT RAISE(ABORT, 'layer_events is append-only'); END;
