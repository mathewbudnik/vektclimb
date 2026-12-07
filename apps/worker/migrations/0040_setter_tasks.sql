-- Setter app (round 2, stage 6): the crew's task list and setters' days off.
CREATE TABLE `setter_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`wall_id` text REFERENCES `walls`(`id`),
	`kind` text NOT NULL CHECK (`kind` IN ('strip', 'wash', 'inspect', 'other')),
	`title` text NOT NULL,
	`due_day` text,
	`assignee` text,
	`done_at` integer,
	`done_by` text,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `setter_tasks_gym_idx` ON `setter_tasks` (`gym_id`, `done_at`, `due_day`);
--> statement-breakpoint
CREATE TABLE `setter_days_off` (
	`staff_id` text NOT NULL REFERENCES `setter_staff`(`id`),
	`day` text NOT NULL,
	PRIMARY KEY (`staff_id`, `day`)
);
