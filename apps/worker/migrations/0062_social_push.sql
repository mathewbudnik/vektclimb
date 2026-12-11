-- K9: social notification switches. Each one covers the inbox row and the push. All on by default.
ALTER TABLE `players` ADD `push_comment` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `players` ADD `push_reply` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `players` ADD `push_respect` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `players` ADD `push_follow` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `players` ADD `push_friend_grade` integer DEFAULT 1 NOT NULL;
