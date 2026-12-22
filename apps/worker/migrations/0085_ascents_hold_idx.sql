-- The gym room's 15-minute alarm looks for sends whose outlier hold just cleared; index only the held rows. Additive.
CREATE INDEX `ascents_hold_idx` ON `ascents` (`gym_id`,`hold_until`) WHERE `hold_until` IS NOT NULL;
