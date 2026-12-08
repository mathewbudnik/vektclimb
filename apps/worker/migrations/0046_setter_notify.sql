-- Setter app (round 3, track B): the setter inbox and setter push.
-- One notice per person told. `link` is an app path ("/setter/sst/day/2026-12-08#wall-w1"). Read once opened.
CREATE TABLE `setter_notices` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`staff_id` text NOT NULL REFERENCES `setter_staff`(`id`),
	`kind` text NOT NULL,
	`text` text NOT NULL,
	`link` text NOT NULL,
	`created_at` integer NOT NULL,
	`read_at` integer
);
--> statement-breakpoint
CREATE INDEX `setter_notices_staff` ON `setter_notices` (`staff_id`, `created_at`);
--> statement-breakpoint
-- A setter's devices, keyed by account (setters have no player). A web push subscription, or an APNs token from the iOS app.
CREATE TABLE `setter_push_subs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`endpoint` text UNIQUE,
	`p256dh` text,
	`auth` text,
	`apns_token` text UNIQUE,
	`created_at` integer NOT NULL,
	CHECK ((`endpoint` IS NOT NULL AND `p256dh` IS NOT NULL AND `auth` IS NOT NULL) OR `apns_token` IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX `setter_push_subs_user` ON `setter_push_subs` (`user_id`);
--> statement-breakpoint
-- Which kinds of notice a setter has switched off for push (the inbox always gets them). No row: all on.
CREATE TABLE `setter_push_prefs` (
	`user_id` text PRIMARY KEY NOT NULL,
	`off_json` text DEFAULT '[]' NOT NULL
);
