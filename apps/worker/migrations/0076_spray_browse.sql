-- S4: staff foot-rule presets, one list per gym (both spray walls share it). A problem that uses one stores it as its own
-- custom text (foot_rule = 'custom'), so removing a preset never changes a problem. No player ids: created_by_staff is
-- the setter_staff row, NULL for an app owner.
CREATE TABLE `spray_foot_presets` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`label` text NOT NULL,
	`created_by_staff` text,
	`created_at` integer NOT NULL,
	`removed_at` integer
);--> statement-breakpoint
CREATE UNIQUE INDEX `spray_foot_presets_label_uq` ON `spray_foot_presets` (`gym_id`, lower(`label`)) WHERE `removed_at` IS NULL;--> statement-breakpoint
CREATE INDEX `spray_foot_presets_gym_idx` ON `spray_foot_presets` (`gym_id`, `created_at`);--> statement-breakpoint
-- S4: browse sorts. Partial on what the list can show; the browse query repeats this WHERE and each expression exactly.
CREATE INDEX `spray_problems_browse_new` ON `spray_problems` (`photo_id`, `published_at` DESC, `id` DESC) WHERE `status` = 'published' AND `deleted_at` IS NULL;--> statement-breakpoint
CREATE INDEX `spray_problems_browse_easy` ON `spray_problems` (`photo_id`, ifnull(`grade`, 18), `published_at` DESC, `id` DESC) WHERE `status` = 'published' AND `deleted_at` IS NULL;--> statement-breakpoint
CREATE INDEX `spray_problems_browse_hard` ON `spray_problems` (`photo_id`, ifnull(`grade`, -1) DESC, `published_at` DESC, `id` DESC) WHERE `status` = 'published' AND `deleted_at` IS NULL;
