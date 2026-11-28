-- Terms agreement: the version of the terms and privacy policy a player agreed to, and when. Null = not yet.
ALTER TABLE `players` ADD `terms_version` text;--> statement-breakpoint
ALTER TABLE `players` ADD `terms_accepted_at` integer;
