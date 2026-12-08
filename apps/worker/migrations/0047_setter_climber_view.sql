-- Setter round 3, track C (climber-facing and data): what climbers see, and the gym's printed tag choices.
-- hide_grades_days: 0 = off; N = climbers see no grade for the first N days of a set; -1 = never.
ALTER TABLE `setter_gyms` ADD `hide_grades_days` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- hide_setters: setter names stay off every climber surface and off printed tags.
ALTER TABLE `setter_gyms` ADD `hide_setters` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- tag_fields_json: the gym's saved tag choices (optional fields, layout, paper); null = the defaults.
ALTER TABLE `setter_gyms` ADD `tag_fields_json` text;
