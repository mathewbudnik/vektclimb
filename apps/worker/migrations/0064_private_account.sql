-- K10: private account. When on, other climbers see only the name on the climber page. Off by default.
ALTER TABLE `players` ADD `private_account` integer DEFAULT 0 NOT NULL;
