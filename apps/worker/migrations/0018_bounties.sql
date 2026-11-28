-- Territory bounties: a gym's weekly hold and climb bounties. Picked when the week opens and never re-picked;
-- a sealed climb bounty's reward is drawn then and stored here. xp_ledger.kind is not a SQL CHECK, so the
-- new 'bounty' kind needs no rebuild (and the ledger guard triggers stay as they are).
CREATE TABLE `bounties` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL,
	`week_start` integer NOT NULL,
	`tier` text NOT NULL,
	`kind` text NOT NULL CHECK (`kind` IN ('hold', 'climb')),
	`slot` text NOT NULL,
	`wall_id` text NOT NULL,
	`climb_id` text,
	`sealed` integer DEFAULT 0 NOT NULL,
	`reward_xp` integer NOT NULL,
	`share_xp` integer NOT NULL,
	`void_at` integer,
	`settled_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`gym_id`) REFERENCES `gyms`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE INDEX `bounties_gym_week_idx` ON `bounties` (`gym_id`,`week_start`);
