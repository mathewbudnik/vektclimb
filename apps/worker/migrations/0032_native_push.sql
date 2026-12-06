-- Native push (spec 2026-12-06 §4): one row per iOS device the app registered with APNs. A token belongs to whoever
-- registered it last; it goes when APNs says it is gone, when the player releases it on sign-out, or with the player.
CREATE TABLE `native_push_tokens` (
	`token` text PRIMARY KEY NOT NULL,
	`player_id` text NOT NULL REFERENCES `players`(`id`) ON DELETE CASCADE,
	`platform` text NOT NULL CHECK (`platform` IN ('ios')),
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `native_push_tokens_player_idx` ON `native_push_tokens` (`player_id`);
