-- C1 safety fixes. A hold remembers the owner's last review, so a Keep sticks: only reporters whose first
-- report comes after it count toward a new hide, and the reports themselves stay as history.
ALTER TABLE `moderation_holds` ADD `reviewed_at` integer;--> statement-breakpoint
-- The purge marks a gym whose territory must rebuild without a purged player's sends; the cron retries until it does.
ALTER TABLE `gyms` ADD `rebuild_due_at` integer;--> statement-breakpoint
-- A purge that failed goes to the back of the queue, so one stuck account doesn't hold up the others.
ALTER TABLE `players` ADD `purge_failed_at` integer;
