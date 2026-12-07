-- Setter app (round 2, stage 2): a colour's family, and the pairs a climber can't tell apart.
ALTER TABLE `setter_colors` ADD `family` text DEFAULT 'neutral' NOT NULL;
--> statement-breakpoint
UPDATE `setter_colors` SET `family` = 'warm' WHERE lower(`name`) LIKE '%red%' OR lower(`name`) LIKE '%orange%' OR lower(`name`) LIKE '%yellow%' OR lower(`name`) LIKE '%pink%';
--> statement-breakpoint
UPDATE `setter_colors` SET `family` = 'cool' WHERE `family` = 'neutral' AND (lower(`name`) LIKE '%green%' OR lower(`name`) LIKE '%blue%' OR lower(`name`) LIKE '%purple%' OR lower(`name`) LIKE '%teal%');
--> statement-breakpoint
CREATE TABLE `setter_color_clashes` (
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`color_a` text NOT NULL REFERENCES `setter_colors`(`id`),
	`color_b` text NOT NULL REFERENCES `setter_colors`(`id`),
	`reason` text DEFAULT 'red-green' NOT NULL,
	PRIMARY KEY (`gym_id`, `color_a`, `color_b`)
);
--> statement-breakpoint
INSERT OR IGNORE INTO `setter_color_clashes` (`gym_id`, `color_a`, `color_b`, `reason`)
SELECT r.`gym_id`, CASE WHEN r.`id` < g.`id` THEN r.`id` ELSE g.`id` END, CASE WHEN r.`id` < g.`id` THEN g.`id` ELSE r.`id` END, 'red-green'
FROM `setter_colors` r JOIN `setter_colors` g ON g.`gym_id` = r.`gym_id`
WHERE r.`id` <> g.`id` AND lower(r.`name`) LIKE '%red%' AND lower(g.`name`) LIKE '%green%' AND r.`retired_at` IS NULL AND g.`retired_at` IS NULL;
