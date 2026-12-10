-- Plastic rebuild "Later" row: contacts (Task 2) and automated reports (Task 3). Contacts are the people who would
-- receive a gym's automated reports. They hold personal data, so only admins read them.
CREATE TABLE `setter_contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`first_name` text NOT NULL,
	`last_name` text NOT NULL DEFAULT '',
	`email` text NOT NULL,
	`role` text NOT NULL DEFAULT '',
	`created_at` integer NOT NULL
);
--> statement-breakpoint
-- One contact per email at a gym, in any letter case: the worker checks first, this settles a race.
CREATE UNIQUE INDEX `setter_contacts_gym_email` ON `setter_contacts` (`gym_id`, lower(`email`));
--> statement-breakpoint
CREATE TABLE `setter_report_configs` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`name` text NOT NULL,
	`period` text NOT NULL CHECK (`period` IN ('month', 'quarter')),
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `setter_report_config_contacts` (
	`config_id` text NOT NULL REFERENCES `setter_report_configs`(`id`),
	`contact_id` text NOT NULL REFERENCES `setter_contacts`(`id`),
	PRIMARY KEY (`config_id`, `contact_id`)
);
