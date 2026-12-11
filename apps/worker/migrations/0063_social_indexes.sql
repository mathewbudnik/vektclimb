-- K9: indexes for the social inbox reads and the push sweep's pruning.
CREATE INDEX IF NOT EXISTS `session_comments_owner_idx` ON `session_comments` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `follows_followee_at_idx` ON `follows` (`followee_id`,`created_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `reactions_target_at_idx` ON `reactions` (`target_type`,`target_id`,`created_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `push_sent_at_idx` ON `push_sent` (`at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `push_throttle_at_idx` ON `push_throttle` (`at`);
