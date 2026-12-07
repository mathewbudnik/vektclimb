-- Setter app (round 3, track R): rope walls. A wall's kind (null = the game wall's kind), its anchor range and how many
-- route places each anchor holds (JSON list of 1s and 2s; null = 1, 2, 1, 2 from the first anchor).
ALTER TABLE `setter_walls` ADD COLUMN `kind` text CHECK (`kind` IN ('boulder', 'rope'));
--> statement-breakpoint
ALTER TABLE `setter_walls` ADD COLUMN `anchor_start` integer;
--> statement-breakpoint
ALTER TABLE `setter_walls` ADD COLUMN `anchor_end` integer;
--> statement-breakpoint
ALTER TABLE `setter_walls` ADD COLUMN `anchor_places_json` text;
--> statement-breakpoint
-- A route's anchor (null for boulders, and for a planned route whose anchor comes from its place on the board) and whether it is lead only.
ALTER TABLE `setter_climbs` ADD COLUMN `anchor` integer;
--> statement-breakpoint
ALTER TABLE `setter_climbs` ADD COLUMN `lead_only` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- The rotation a rope wall without its own uses; null = the gym's stale_weeks.
ALTER TABLE `setter_gyms` ADD COLUMN `stale_weeks_rope` integer;
--> statement-breakpoint
-- Named colour groups per gym. 'blend' is the colours that run together on a rope (owner 2026-12-07: red, pink, orange).
CREATE TABLE `setter_color_groups` (
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`name` text NOT NULL,
	`color_id` text NOT NULL REFERENCES `setter_colors`(`id`),
	PRIMARY KEY (`gym_id`, `name`, `color_id`)
);
--> statement-breakpoint
INSERT OR IGNORE INTO `setter_color_groups` (`gym_id`, `name`, `color_id`)
SELECT `gym_id`, 'blend', `id` FROM `setter_colors`
WHERE `retired_at` IS NULL AND (lower(`name`) LIKE '%red%' OR lower(`name`) LIKE '%pink%' OR lower(`name`) LIKE '%orange%');
