-- K22: the first-run list (invite sent, list hidden) and optional body size, whole centimetres, seen only by the player.
ALTER TABLE `players` ADD `invited_at` integer;--> statement-breakpoint
ALTER TABLE `players` ADD `checklist_hidden_at` integer;--> statement-breakpoint
ALTER TABLE `players` ADD `height_cm` integer CHECK (`height_cm` IS NULL OR `height_cm` BETWEEN 100 AND 250);--> statement-breakpoint
ALTER TABLE `players` ADD `reach_cm` integer CHECK (`reach_cm` IS NULL OR `reach_cm` BETWEEN 100 AND 280);
