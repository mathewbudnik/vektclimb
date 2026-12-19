-- One piece of setting work (docs/plan/setting-day.md): a stretch of climbs stripped and set again, or a few boulders
-- added. doc_json is the shared JobDoc; an edit is written only at the version it was read at.
CREATE TABLE `setter_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`state` text NOT NULL CHECK (`state` IN ('open', 'up', 'off')),
	`version` integer DEFAULT 1 NOT NULL,
	`doc_json` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	-- When its climbs were hidden: climbs.removed_at and setter_climbs.stripped_at carry the same time, so only they come back.
	`down_at` integer NOT NULL,
	`up_at` integer,
	-- A publish under way; past a minute it was cut off and may be pressed again.
	`busy_at` integer
);
--> statement-breakpoint
CREATE INDEX `setter_jobs_gym_idx` ON `setter_jobs` (`gym_id`, `state`);
