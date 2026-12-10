-- K14: Classics checks "this rater has a live send of this climb" once per rating (REPEAT_LIVE scans by user and climb too).
CREATE INDEX IF NOT EXISTS `ascents_user_climb_idx` ON `ascents` (`user_id`, `climb_id`);
