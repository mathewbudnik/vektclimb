-- Emailed-code rate limits: one row per send or sign-in attempt, keyed by kind ('send-email', 'send-ip',
-- 'sign-in-email') and the lower-cased email or the IP. Rows older than the window are pruned on each attempt.
CREATE TABLE `otp_attempts` (
	`kind` text NOT NULL,
	`key` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `otp_attempts_kind_key_idx` ON `otp_attempts` (`kind`,`key`,`at`);
