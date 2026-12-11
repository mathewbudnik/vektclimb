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
--> statement-breakpoint
-- One stored run per config and finished period (start and end, so a quarter and its first month are two runs): a unique index keeps one when the tick and "Make it now" race. The HTML
-- is the report as it read when made. sent_at stays NULL while email is off; send_note says why.
CREATE TABLE `setter_report_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`config_id` text NOT NULL REFERENCES `setter_report_configs`(`id`),
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`html` text NOT NULL,
	`created_at` integer NOT NULL,
	`sent_at` integer,
	`send_note` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `setter_report_runs_period` ON `setter_report_runs` (`config_id`, `period_start`, `period_end`);
