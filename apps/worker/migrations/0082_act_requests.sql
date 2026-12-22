-- Counted writes per player for hourly limits on routes with no ledger of their own (beta uploads and posters, follows,
-- blocks, reactions). One row per accepted write; a player's rows past the hour are pruned on their next write. Additive.
CREATE TABLE `act_requests` (
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`at` integer NOT NULL
);--> statement-breakpoint
CREATE INDEX `act_requests_user_idx` ON `act_requests` (`user_id`,`kind`,`at`);
